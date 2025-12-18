import React, { useState } from 'react';
import { Player, Transaction, ChartDataPoint } from '../types';
import { getNetProfit, formatCurrency } from '../utils';
import { PLAYER_COLORS } from '../constants';
import Button from './Button';
import { Trophy, TrendingUp, TrendingDown, RefreshCw, Clock, Activity, Flag } from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';

interface GameSummaryProps {
  players: Player[];
  transactions: Transaction[];
  onRestart: () => void;
}

const GameSummary: React.FC<GameSummaryProps> = ({ players, transactions, onRestart }) => {
  const [showRestartModal, setShowRestartModal] = useState(false);

  if (!players || players.length === 0) {
    return (
      <div className="text-center mt-20">
        <h2 className="text-2xl text-slate-400">Inga speldata tillgängliga.</h2>
        <Button onClick={onRestart} className="mt-4">Starta om</Button>
      </div>
    );
  }

  const sortedByProfit = [...players].sort((a, b) => 
    getNetProfit(b.currentStack, b.totalBuyIn) - getNetProfit(a.currentStack, a.totalBuyIn)
  );

  const winner = sortedByProfit[0];
  
  // Calculate Duration
  const startTime = transactions[0]?.timestamp || Date.now();
  const endTime = Date.now();
  const durationHours = Math.max((endTime - startTime) / (1000 * 60 * 60), 0.1);

  // Volatility
  const volatilityScore = players.map(p => {
    return { 
      ...p, 
      score: Math.abs(getNetProfit(p.currentStack, p.totalBuyIn)) 
    };
  }).sort((a, b) => b.score - a.score)[0];

  // Count "Table Rounds" (Number of actual Hands played, ignoring folds/buys)
  const totalTableRounds = transactions.filter(t => t.type === 'HAND').length;

  // --- Forward Replay Chart Logic ---
  const chartData: ChartDataPoint[] = [];
  const liveStacks = new Map<string, number>();
  const activeStatus = new Map<string, boolean>();
  
  // Calculate initial starting stacks (from Setup phase)
  players.forEach(p => {
    const buyInTxs = transactions.filter(t => t.type === 'BUY_IN' && t.toPlayerId === p.id);
    const totalBuyInTxAmount = buyInTxs.reduce((sum, t) => sum + t.amount, 0);
    const initialStart = p.totalBuyIn - totalBuyInTxAmount;
    
    liveStacks.set(p.id, initialStart);
    // If they have initial money not from a TX, they started active.
    activeStatus.set(p.id, initialStart > 0);
  });

  // Create "Start" Data Point
  const startPoint: ChartDataPoint = { name: 'Start' };
  players.forEach(p => {
     if (activeStatus.get(p.id)) {
        startPoint[p.name] = liveStacks.get(p.id) || 0;
     }
  });
  chartData.push(startPoint);

  // 2. Iterate Transactions Forward
  // FILTER: We exclude ROUND_PASS from the chart to prevent X-axis inflation.
  // We only want points where money moves or status changes.
  const relevantTransactions = [...transactions]
    .sort((a, b) => a.timestamp - b.timestamp)
    .filter(t => t.type !== 'ROUND_PASS');
  
  relevantTransactions.forEach((t, index) => {
     // Apply transaction logic to liveStacks
     
     if (t.type === 'BUY_IN') {
       if (t.toPlayerId) {
         const current = liveStacks.get(t.toPlayerId) || 0;
         liveStacks.set(t.toPlayerId, current + t.amount);
         activeStatus.set(t.toPlayerId, true);
       }
     } else if (t.type === 'HAND') {
       if (t.toPlayerId) { // Winner
          const current = liveStacks.get(t.toPlayerId) || 0;
          liveStacks.set(t.toPlayerId, current + t.amount);
       }
       if (t.fromPlayerIds && t.fromPlayerIds.length > 0) { // Losers
          const split = t.amount / t.fromPlayerIds.length;
          t.fromPlayerIds.forEach(id => {
             const current = liveStacks.get(id) || 0;
             liveStacks.set(id, current - split);
          });
       }
     } else if (t.type === 'PENALTY_YELLOW') {
       if (t.fromPlayerIds?.[0]) { // Sinner
          const sinnerId = t.fromPlayerIds[0];
          const current = liveStacks.get(sinnerId) || 0;
          liveStacks.set(sinnerId, current - t.amount);
       }
       if (t.amount > 0) {
          const beneficiaries = players.filter(p => p.id !== t.fromPlayerIds[0] && activeStatus.get(p.id));
          if (beneficiaries.length > 0) {
             const share = t.amount / beneficiaries.length;
             beneficiaries.forEach(b => {
                const current = liveStacks.get(b.id) || 0;
                liveStacks.set(b.id, current + share);
             });
          }
       }
     } else if (t.type === 'PLAYER_LEAVE') {
       if (t.fromPlayerIds && t.fromPlayerIds.length > 0) {
           const pid = t.fromPlayerIds[0];
           if (t.description.includes('lämnade')) {
               activeStatus.set(pid, false);
           } else {
               activeStatus.set(pid, true);
           }
       }
     }

     // Create Data Point for this step
     const point: ChartDataPoint = { name: `${index + 1}` };
     players.forEach(p => {
        // Only draw point if active
        if (activeStatus.get(p.id)) {
           point[p.name] = liveStacks.get(p.id) || 0;
        } else {
           point[p.name] = null as any; 
        }
     });
     chartData.push(point);
  });


  return (
    <div className="space-y-8 animate-in fade-in duration-700">
      
      {/* Header & Leaderboard */}
      <div className="text-center mb-8">
        <h1 className="text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-500 mb-2">
          Slutresultat
        </h1>
        <p className="text-slate-400 mb-8">
          Spelade {totalTableRounds} händer över {durationHours.toFixed(1)} timmar
        </p>

        {/* Big Leaderboard Table */}
        <div className="max-w-3xl mx-auto bg-slate-800 rounded-xl border border-slate-700 overflow-hidden shadow-2xl">
           <div className="bg-slate-900 px-6 py-4 border-b border-slate-700 flex items-center justify-center gap-2">
             <Trophy className="w-5 h-5 text-yellow-500" />
             <h2 className="text-lg font-bold text-white uppercase tracking-wider">Leaderboard</h2>
           </div>
           <table className="w-full text-left">
             <tbody className="divide-y divide-slate-700">
               {sortedByProfit.map((p, idx) => {
                 const profit = getNetProfit(p.currentStack, p.totalBuyIn);
                 return (
                   <tr key={p.id} className="hover:bg-slate-700/50">
                     <td className="px-6 py-4 w-16 text-center">
                       <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-bold text-sm 
                         ${idx === 0 ? 'bg-yellow-500 text-yellow-900' : 
                           idx === 1 ? 'bg-slate-400 text-slate-900' : 
                           idx === 2 ? 'bg-amber-700 text-amber-200' : 'text-slate-500'}`}>
                         {idx + 1}
                       </span>
                     </td>
                     <td className="px-6 py-4">
                       <div className="font-bold text-lg text-white">{p.name}</div>
                       <div className="text-xs text-slate-500">Inköp: {p.totalBuyIn} kr</div>
                     </td>
                     <td className="px-6 py-4 text-right">
                       <div className="text-2xl font-mono font-bold text-slate-200">{formatCurrency(p.currentStack)}</div>
                       <div className={`text-sm font-bold ${profit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                         {profit > 0 ? '+' : ''}{profit} kr
                       </div>
                     </td>
                   </tr>
                 );
               })}
             </tbody>
           </table>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Winner */}
        <div className="bg-gradient-to-b from-yellow-900/20 to-slate-800 border border-yellow-700/30 rounded-xl p-4 text-center">
          <h3 className="text-yellow-400 font-bold uppercase text-xs tracking-wider mb-1">Störst Vinst</h3>
          <p className="text-xl font-bold text-white">{winner.name}</p>
          <p className="text-emerald-400 font-mono">+{formatCurrency(getNetProfit(winner.currentStack, winner.totalBuyIn))}</p>
        </div>

        {/* Volatile */}
        <div className="bg-gradient-to-b from-blue-900/20 to-slate-800 border border-blue-900/30 rounded-xl p-4 text-center">
          <h3 className="text-blue-400 font-bold uppercase text-xs tracking-wider mb-1">Mest Volatil</h3>
          <p className="text-xl font-bold text-white">{volatilityScore.name}</p>
          <p className="text-slate-400 text-xs">Berg-och-dalbana</p>
        </div>

        {/* Hourly Rate */}
        <div className="bg-gradient-to-b from-emerald-900/20 to-slate-800 border border-emerald-900/30 rounded-xl p-4 text-center">
          <h3 className="text-emerald-400 font-bold uppercase text-xs tracking-wider mb-1">Timlön (Vinnare)</h3>
          <p className="text-xl font-bold text-white">
             {formatCurrency(getNetProfit(winner.currentStack, winner.totalBuyIn) / durationHours)} / h
          </p>
        </div>
      </div>

      {/* Charts Section */}
      <div className="bg-slate-800 rounded-xl p-6 shadow-xl border border-slate-700">
        <h3 className="text-lg font-bold text-slate-200 mb-6 flex items-center">
          <TrendingUp className="w-5 h-5 mr-2 text-emerald-500" />
          Stack Historik (Live)
        </h3>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                {players.map((player, index) => (
                  <linearGradient key={player.id} id={`color${player.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={PLAYER_COLORS[index % PLAYER_COLORS.length]} stopOpacity={0.1}/>
                    <stop offset="95%" stopColor={PLAYER_COLORS[index % PLAYER_COLORS.length]} stopOpacity={0}/>
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip 
                contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#f1f5f9' }}
              />
              <Legend />
              {players.map((player, index) => (
                <Area 
                  key={player.id} 
                  type="monotone" 
                  dataKey={player.name} 
                  stroke={PLAYER_COLORS[index % PLAYER_COLORS.length]} 
                  fillOpacity={1} 
                  fill={`url(#color${player.id})`} 
                  strokeWidth={2}
                  connectNulls={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="flex justify-center pt-8">
        <Button onClick={() => setShowRestartModal(true)} size="lg" variant="secondary">
          <RefreshCw className="w-5 h-5 mr-2" />
          Starta Nytt Parti
        </Button>
      </div>

      {/* RESTART CONFIRMATION MODAL */}
      {showRestartModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl shadow-2xl p-6">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-red-900/30 rounded-full flex items-center justify-center mb-4 text-red-500">
                <Flag className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Börja om helt?</h3>
              <p className="text-slate-400 mb-6">
                All data från detta parti kommer att raderas permanent.
              </p>
              <div className="flex gap-3 w-full">
                <Button variant="secondary" className="flex-1" onClick={() => setShowRestartModal(false)}>
                  Avbryt
                </Button>
                <Button variant="danger" className="flex-1" onClick={onRestart}>
                  Ja, rensa allt
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default GameSummary;