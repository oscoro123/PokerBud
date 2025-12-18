import React, { useState } from 'react';
import { Player, Transaction } from '../types';
import { generateId, formatCurrency, getNetProfit } from '../utils';
import { YELLOW_CARD_FINE, YELLOW_CARD_THRESHOLD } from '../constants';
import Button from './Button';
import { 
  AlertTriangle, PlusCircle, DollarSign, Flag, BookOpen, X, Gavel, MinusCircle, Clock, MoreHorizontal, Hash, Power, LogOut, Trophy, TrendingUp, UserPlus
} from 'lucide-react';

interface GameDashboardProps {
  players: Player[];
  transactions: Transaction[];
  updateGameState: (players: Player[], transaction: Transaction) => void;
  onEndGame: () => void;
}

const GameDashboard: React.FC<GameDashboardProps> = ({ players, transactions, updateGameState, onEndGame }) => {
  // Modals state
  const [showHandModal, setShowHandModal] = useState(false);
  const [showRebuyModal, setShowRebuyModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showEndGameModal, setShowEndGameModal] = useState(false);
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  
  // Quick Adjust State (for the "..." menu)
  const [adjustingPlayer, setAdjustingPlayer] = useState<{id: string, type: 'add' | 'sub'} | null>(null);
  const [customAdjustAmount, setCustomAdjustAmount] = useState('');

  // Form state
  const [selectedWinnerId, setSelectedWinnerId] = useState<string>('');
  const [roundAmount, setRoundAmount] = useState<string>('');
  
  // Rebuy Form
  const [selectedRebuyPlayerId, setSelectedRebuyPlayerId] = useState('');
  const [rebuyAmount, setRebuyAmount] = useState('200');

  // Add Player Form
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerBuyIn, setNewPlayerBuyIn] = useState('200');

  // Stats
  const totalPot = players.reduce((sum, p) => sum + p.currentStack, 0);
  const leaders = [...players]
    .sort((a, b) => getNetProfit(b.currentStack, b.totalBuyIn) - getNetProfit(a.currentStack, a.totalBuyIn))
    .slice(0, 3);

  // --- Hand Logic (Big Pot) ---
  const handleHandSubmit = () => {
    if (!selectedWinnerId || !roundAmount) return;
    const amount = parseInt(roundAmount);
    if (isNaN(amount) || amount <= 0) return;

    const winner = players.find(p => p.id === selectedWinnerId);
    if (!winner) return;

    const activeLosers = players.filter(p => p.id !== selectedWinnerId && p.isActive);
    if (activeLosers.length === 0) return;

    const splitCost = amount / activeLosers.length;

    const updatedPlayers = players.map(p => {
      if (p.id === selectedWinnerId) {
        return { 
          ...p, 
          currentStack: p.currentStack + amount, 
          handsWon: p.handsWon + 1,
          handsPlayed: p.handsPlayed + 1 
        };
      }
      if (p.isActive) {
        return { 
          ...p, 
          currentStack: p.currentStack - splitCost,
          handsPlayed: p.handsPlayed + 1
        };
      }
      return p;
    });

    const transaction: Transaction = {
      id: generateId(),
      timestamp: Date.now(),
      type: 'HAND',
      description: `${winner.name} vann potten (${amount} kr)`,
      amount: amount,
      fromPlayerIds: activeLosers.map(p => p.id),
      toPlayerId: selectedWinnerId,
    };

    updateGameState(updatedPlayers, transaction);
    setRoundAmount('');
    setSelectedWinnerId('');
    setShowHandModal(false);
  };

  // --- Single Player Adjustment Logic (Direct & Modal) ---
  const handleDirectAdjust = (playerId: string, amount: number, isAdd: boolean) => {
    const player = players.find(p => p.id === playerId);
    if (!player) return;

    const newStack = isAdd ? player.currentStack + amount : player.currentStack - amount;
    
    // Update player - Increment handsPlayed on any money adjustment
    const updatedPlayers = players.map(p => 
      p.id === player.id 
        ? { 
            ...p, 
            currentStack: newStack, 
            handsWon: isAdd ? p.handsWon + 1 : p.handsWon,
            handsPlayed: p.handsPlayed + 1 
          } 
        : p
    );

    const transaction: Transaction = {
      id: generateId(),
      timestamp: Date.now(),
      type: 'HAND', // Treated as a hand/round event
      description: `${player.name} ${isAdd ? 'vann' : 'förlorade'} ${amount} kr`,
      amount: amount,
      fromPlayerIds: isAdd ? [] : [player.id],
      toPlayerId: isAdd ? player.id : undefined,
    };

    updateGameState(updatedPlayers, transaction);
  };

  const handleModalAdjust = (amount: number) => {
    if (!adjustingPlayer) return;
    handleDirectAdjust(adjustingPlayer.id, amount, adjustingPlayer.type === 'add');
    setAdjustingPlayer(null);
    setCustomAdjustAmount('');
  };

  // --- Pass/Fold Round (No Money, Just count) ---
  const handlePlayerPass = (playerId: string) => {
     const updatedPlayers = players.map(p => 
      p.id === playerId ? { ...p, handsPlayed: p.handsPlayed + 1 } : p
    );
    const transaction: Transaction = {
      id: generateId(),
      timestamp: Date.now(),
      type: 'ROUND_PASS',
      description: `${players.find(p => p.id === playerId)?.name} passade (ingen insats)`,
      amount: 0,
      fromPlayerIds: [],
    };
    updateGameState(updatedPlayers, transaction);
  };

  // --- Toggle Active (Sit Out / Leave) ---
  const handleToggleActive = (playerId: string) => {
    const player = players.find(p => p.id === playerId);
    if (!player) return;

    const newActiveState = !player.isActive;
    const updatedPlayers = players.map(p => 
      p.id === playerId ? { ...p, isActive: newActiveState } : p
    );

    const transaction: Transaction = {
      id: generateId(),
      timestamp: Date.now(),
      type: 'PLAYER_LEAVE',
      description: `${player.name} ${newActiveState ? 'kom tillbaka till' : 'lämnade'} bordet`,
      amount: 0,
      fromPlayerIds: [],
    };
    updateGameState(updatedPlayers, transaction);
  };

  // --- Penalty Logic (Yellow) ---
  const handlePenalty = (playerId: string) => {
    const sinner = players.find(p => p.id === playerId);
    if (!sinner) return;

    let updatedPlayers = [...players];
    let transactionDescription = '';
    let transactionAmount = 0;
    
    // Increment yellow card count first
    let newYellowCount = sinner.yellowCards + 1;

    // Check threshold (3)
    if (newYellowCount >= YELLOW_CARD_THRESHOLD) {
      
      // Fine Logic: 5kr to EACH other player.
      const beneficiaries = players.filter(p => p.id !== playerId && p.isActive);
      const finePerPerson = YELLOW_CARD_FINE;
      const totalFine = finePerPerson * beneficiaries.length;
      
      transactionAmount = totalFine;
      transactionDescription = `${sinner.name} nådde 3 gula kort -> BÖTER ${totalFine} kr! (${finePerPerson}kr till varje spelare)`;

      updatedPlayers = players.map(p => {
        if (p.id === playerId) {
          return { 
            ...p, 
            yellowCards: 0, // Reset to 0
            currentStack: p.currentStack - totalFine,
            penaltiesPaid: p.penaltiesPaid + totalFine 
          };
        }
        if (p.isActive) {
          // Give money to others
          return { ...p, currentStack: p.currentStack + finePerPerson };
        }
        return p;
      });
    } else {
      // Just increment
      transactionDescription = `${sinner.name} fick gult kort #${newYellowCount}`;
      updatedPlayers = players.map(p => 
        p.id === playerId ? { ...p, yellowCards: newYellowCount } : p
      );
    }

    const transaction: Transaction = {
      id: generateId(),
      timestamp: Date.now(),
      type: 'PENALTY_YELLOW',
      description: transactionDescription,
      amount: transactionAmount,
      fromPlayerIds: [playerId],
      toPlayerId: undefined 
    };

    updateGameState(updatedPlayers, transaction);
  };

  // --- Rebuy Logic ---
  const handleRebuy = () => {
    if (!selectedRebuyPlayerId || !rebuyAmount) return;
    const amount = parseInt(rebuyAmount);
    if (isNaN(amount) || amount <= 0) return;

    const player = players.find(p => p.id === selectedRebuyPlayerId);
    if (!player) return;

    const updatedPlayers = players.map(p => 
      p.id === selectedRebuyPlayerId 
        ? { ...p, totalBuyIn: p.totalBuyIn + amount, currentStack: p.currentStack + amount } 
        : p
    );

    const transaction: Transaction = {
      id: generateId(),
      timestamp: Date.now(),
      type: 'BUY_IN',
      description: `${player.name} köpte in för ${amount} kr`,
      amount: amount,
      fromPlayerIds: [selectedRebuyPlayerId],
      toPlayerId: selectedRebuyPlayerId
    };

    updateGameState(updatedPlayers, transaction);
    setShowRebuyModal(false);
  };

  // --- Add Player Logic ---
  const handleAddPlayer = () => {
    if (!newPlayerName || !newPlayerBuyIn) return;
    const amount = parseInt(newPlayerBuyIn);
    if (isNaN(amount) || amount < 0) return;

    const newId = generateId();
    const newPlayer: Player = {
      id: newId,
      name: newPlayerName,
      totalBuyIn: amount,
      currentStack: amount,
      yellowCards: 0,
      isActive: true,
      handsWon: 0,
      handsPlayed: 0,
      penaltiesPaid: 0,
    };

    const updatedPlayers = [...players, newPlayer];

    // Log the buy-in as a transaction
    const transaction: Transaction = {
      id: generateId(),
      timestamp: Date.now(),
      type: 'BUY_IN',
      description: `${newPlayerName} gick med i spelet (Buy-in: ${amount} kr)`,
      amount: amount,
      fromPlayerIds: [newId],
      toPlayerId: newId
    };

    updateGameState(updatedPlayers, transaction);
    setNewPlayerName('');
    setShowAddPlayerModal(false);
  };

  return (
    <div className="pb-24">
      {/* --- Live Stats Header --- */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {/* Total Pot Card */}
        <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700 shadow-lg flex items-center justify-between">
           <div>
             <h3 className="text-slate-400 text-xs uppercase font-bold tracking-wider">Totalt på bordet</h3>
             <p className="text-3xl font-mono font-bold text-emerald-400 drop-shadow-sm">{formatCurrency(totalPot)}</p>
           </div>
           <div className="h-12 w-12 rounded-full bg-emerald-900/30 flex items-center justify-center border border-emerald-500/20">
             <DollarSign className="w-6 h-6 text-emerald-500" />
           </div>
        </div>

        {/* Mini Leaderboard */}
        <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700 shadow-lg">
          <h3 className="text-slate-400 text-xs uppercase font-bold tracking-wider mb-2 flex items-center">
            <Trophy className="w-3 h-3 mr-1 text-yellow-500" />
            Topplistan
          </h3>
          <div className="flex gap-4 overflow-x-auto">
            {leaders.map((p, idx) => {
              const profit = getNetProfit(p.currentStack, p.totalBuyIn);
              return (
                <div key={p.id} className="flex items-center gap-2 bg-slate-900/50 px-2 py-1 rounded-lg">
                  <span className={`font-bold text-sm ${idx === 0 ? 'text-yellow-400' : 'text-slate-300'}`}>#{idx+1}</span>
                  <span className="text-sm text-slate-200 font-medium">{p.name}</span>
                  <span className={`text-xs font-mono ${profit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {profit > 0 ? '+' : ''}{profit}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top Controls */}
      <div className="flex justify-end mb-4">
        {/* Placeholder if needed */}
      </div>

      {/* Player Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        {players.map((player) => {
           const profit = getNetProfit(player.currentStack, player.totalBuyIn);
           return (
             <div 
                key={player.id} 
                className={`rounded-xl p-4 border shadow-lg flex flex-col justify-between transition-all ${
                  player.isActive 
                  ? 'bg-slate-800 border-slate-700' 
                  : 'bg-slate-900/50 border-slate-800 opacity-60 grayscale'
                }`}
             >
                {/* Header: Name, Stack, Status */}
                <div className="flex justify-between items-start mb-4 border-b border-slate-700 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                        <div className="font-bold text-lg text-white">{player.name}</div>
                        {!player.isActive && <span className="text-[10px] uppercase bg-slate-700 text-slate-400 px-1 rounded">Ute</span>}
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                        <div className={`text-xs font-mono font-medium ${profit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {profit > 0 ? '+' : ''}{profit} kr
                        </div>
                        <div className="text-xs text-slate-500 flex items-center bg-slate-900/50 px-2 py-0.5 rounded-full">
                            <Hash className="w-3 h-3 mr-1" />
                            {player.handsPlayed}
                        </div>
                    </div>
                  </div>
                  <div className="text-2xl font-mono font-bold text-slate-200">
                    {formatCurrency(player.currentStack)}
                  </div>
                </div>

                {/* Direct Action Buttons - Only if active */}
                {player.isActive && (
                    <div className="space-y-2 mb-4">
                    {/* Plus Row */}
                    <div className="grid grid-cols-5 gap-1">
                        <button onClick={() => handleDirectAdjust(player.id, 1, true)} className="bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-800/50 text-emerald-300 rounded font-bold py-2 text-xs transition-colors active:scale-95">+1</button>
                        <button onClick={() => handleDirectAdjust(player.id, 2, true)} className="bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-800/50 text-emerald-300 rounded font-bold py-2 text-xs transition-colors active:scale-95">+2</button>
                        <button onClick={() => handleDirectAdjust(player.id, 5, true)} className="bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-800/50 text-emerald-300 rounded font-bold py-2 text-xs transition-colors active:scale-95">+5</button>
                        <button onClick={() => handleDirectAdjust(player.id, 10, true)} className="bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-800/50 text-emerald-300 rounded font-bold py-2 text-xs transition-colors active:scale-95">+10</button>
                        <button onClick={() => setAdjustingPlayer({ id: player.id, type: 'add' })} className="bg-slate-700 hover:bg-slate-600 text-slate-300 rounded flex items-center justify-center transition-colors active:scale-95">
                        <MoreHorizontal className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Minus Row */}
                    <div className="grid grid-cols-5 gap-1">
                        <button onClick={() => handleDirectAdjust(player.id, 1, false)} className="bg-red-900/40 hover:bg-red-800/60 border border-red-800/50 text-red-300 rounded font-bold py-2 text-xs transition-colors active:scale-95">-1</button>
                        <button onClick={() => handleDirectAdjust(player.id, 2, false)} className="bg-red-900/40 hover:bg-red-800/60 border border-red-800/50 text-red-300 rounded font-bold py-2 text-xs transition-colors active:scale-95">-2</button>
                        <button onClick={() => handleDirectAdjust(player.id, 5, false)} className="bg-red-900/40 hover:bg-red-800/60 border border-red-800/50 text-red-300 rounded font-bold py-2 text-xs transition-colors active:scale-95">-5</button>
                        <button onClick={() => handleDirectAdjust(player.id, 10, false)} className="bg-red-900/40 hover:bg-red-800/60 border border-red-800/50 text-red-300 rounded font-bold py-2 text-xs transition-colors active:scale-95">-10</button>
                        <button onClick={() => setAdjustingPlayer({ id: player.id, type: 'sub' })} className="bg-slate-700 hover:bg-slate-600 text-slate-300 rounded flex items-center justify-center transition-colors active:scale-95">
                        <MoreHorizontal className="w-4 h-4" />
                        </button>
                    </div>
                    </div>
                )}

                {/* Footer Controls */}
                <div className="flex justify-between items-center pt-2 border-t border-slate-700/50 mt-2">
                   {/* Pass/Fold Button */}
                   {player.isActive ? (
                        <button 
                            onClick={() => handlePlayerPass(player.id)}
                            className="flex items-center gap-1 text-xs text-blue-300 hover:text-white px-2 py-1 rounded hover:bg-blue-900/30 transition-colors"
                        >
                            <Clock className="w-3 h-3" />
                            Fold (+1)
                        </button>
                   ) : (
                       <span className="text-xs text-slate-600 italic">Har lämnat bordet</span>
                   )}

                   <div className="flex items-center gap-2">
                        {/* Yellow Cards */}
                        {player.isActive && (
                            <button 
                                onClick={() => handlePenalty(player.id)}
                                className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900/50 hover:bg-slate-900 border border-slate-700 hover:border-amber-500/50 transition-all text-xs text-slate-400 hover:text-amber-400"
                            >
                                <AlertTriangle className={`w-3 h-3 ${player.yellowCards > 0 ? 'text-amber-500 fill-amber-500' : 'text-slate-500'}`} />
                                <span>{player.yellowCards}</span>
                            </button>
                        )}
                        
                        {/* Toggle Active/Leave */}
                        <button 
                            onClick={() => handleToggleActive(player.id)}
                            className={`p-1.5 rounded-full transition-colors ${player.isActive ? 'text-slate-600 hover:text-red-400 hover:bg-red-900/20' : 'text-emerald-600 hover:text-emerald-400 hover:bg-emerald-900/20'}`}
                            title={player.isActive ? "Lämna bordet" : "Kom tillbaka"}
                        >
                            {player.isActive ? <LogOut className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                        </button>
                   </div>
                </div>
             </div>
           );
        })}
      </div>

      {/* Manual Big Pot Button */}
      <div className="flex justify-center mb-8">
        <button 
          onClick={() => setShowHandModal(true)}
          className="text-slate-500 hover:text-slate-300 text-sm flex items-center gap-2 transition-colors"
        >
          <DollarSign className="w-4 h-4" />
          Registrera stor pott (Flera förlorare)
        </button>
      </div>

      {/* Footer Controls */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-slate-900/90 backdrop-blur-md border-t border-slate-800 flex justify-between gap-4 z-10 max-w-7xl mx-auto">
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowRebuyModal(true)}>
            <PlusCircle className="w-4 h-4 mr-2" />
            Rebuy
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setShowAddPlayerModal(true)}>
            <UserPlus className="w-4 h-4 mr-2" />
            Ny Spelare
          </Button>
        </div>
        
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowRulesModal(true)}>
            <BookOpen className="w-4 h-4 mr-2" />
            Regler
          </Button>
          <Button variant="danger" size="sm" onClick={() => setShowEndGameModal(true)}>
            <Flag className="w-4 h-4 mr-2" />
            Avsluta
          </Button>
        </div>
      </div>

      {/* --- ADD PLAYER MODAL --- */}
      {showAddPlayerModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 rounded-xl p-6 w-full max-w-md shadow-2xl border border-slate-700">
            <h3 className="text-xl font-bold text-white mb-4">Lägg till Ny Spelare</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Namn</label>
                <input 
                  type="text" 
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white outline-none"
                  placeholder="Spelarnamn"
                />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Inköp (Buy-in)</label>
                <input 
                  type="number" 
                  value={newPlayerBuyIn}
                  onChange={(e) => setNewPlayerBuyIn(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <Button variant="ghost" onClick={() => setShowAddPlayerModal(false)}>Avbryt</Button>
              <Button onClick={handleAddPlayer} disabled={!newPlayerName || !newPlayerBuyIn}>Lägg till</Button>
            </div>
          </div>
        </div>
      )}

      {/* --- END GAME CONFIRMATION MODAL --- */}
      {showEndGameModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl shadow-2xl p-6">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-red-900/30 rounded-full flex items-center justify-center mb-4 text-red-500">
                <Flag className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Avsluta spelet?</h3>
              <p className="text-slate-400 mb-6">
                Detta avslutar sessionen och visar resultatet, topplistan och grafer.
              </p>
              <div className="flex gap-3 w-full">
                <Button variant="secondary" className="flex-1" onClick={() => setShowEndGameModal(false)}>
                  Avbryt
                </Button>
                <Button variant="danger" className="flex-1" onClick={onEndGame}>
                  Avsluta
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- QUICK ADJUST MODAL (For the "..." button) --- */}
      {adjustingPlayer && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
           <div className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl shadow-2xl p-6 transform transition-all scale-100">
              <h3 className="text-center text-lg font-bold text-white mb-6">
                {adjustingPlayer.type === 'add' ? 'Lägg till vinst' : 'Dra av förlust'}
                <span className="block text-sm text-slate-400 font-normal mt-1">
                  {players.find(p => p.id === adjustingPlayer.id)?.name}
                </span>
              </h3>

              {/* Quick Chips */}
              <div className="grid grid-cols-3 gap-3 mb-6">
                {[20, 50, 100, 200, 500].map(amt => (
                  <button
                    key={amt}
                    onClick={() => handleModalAdjust(amt)}
                    className={`py-3 rounded-xl font-bold text-lg shadow-lg border transition-transform hover:scale-105 active:scale-95 ${
                      adjustingPlayer.type === 'add' 
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-emerald-900/40' 
                        : 'bg-red-600 border-red-500 text-white shadow-red-900/40'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
                <div className="col-span-1 flex items-center justify-center text-slate-500 font-medium">
                  kr
                </div>
              </div>

              {/* Custom Input */}
              <div className="flex gap-2">
                <input 
                  type="number"
                  placeholder="Annat belopp"
                  value={customAdjustAmount}
                  onChange={(e) => setCustomAdjustAmount(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-4 text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  autoFocus
                />
                <Button 
                  onClick={() => handleModalAdjust(parseInt(customAdjustAmount) || 0)}
                  disabled={!customAdjustAmount}
                  variant={adjustingPlayer.type === 'add' ? 'primary' : 'danger'}
                >
                  OK
                </Button>
              </div>

              <button 
                onClick={() => setAdjustingPlayer(null)}
                className="w-full mt-6 py-3 text-slate-400 hover:text-white transition-colors"
              >
                Avbryt
              </button>
           </div>
        </div>
      )}

      {/* --- HAND MODAL (Original) --- */}
      {showHandModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center">
              <h3 className="text-xl font-bold text-white">Registrera Stor Pott</h3>
              <button onClick={() => setShowHandModal(false)} className="text-slate-400 hover:text-white"><X className="w-6 h-6" /></button>
            </div>
            
            <div className="p-6 overflow-y-auto">
              <p className="text-sm text-slate-400 mb-4 bg-slate-800 p-3 rounded">
                Använd detta för potter där flera spelare delar på förlusten.
              </p>
              <label className="block text-sm text-slate-400 mb-3">Vem vann?</label>
              <div className="grid grid-cols-3 gap-3 mb-6">
                {players.map(p => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedWinnerId(p.id)}
                    disabled={!p.isActive}
                    className={`p-3 rounded-xl border transition-all text-sm font-bold ${
                      selectedWinnerId === p.id 
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-900/50 scale-105' 
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'
                    } ${!p.isActive ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>

              <label className="block text-sm text-slate-400 mb-3">Hur mycket?</label>
              <div className="relative mb-8">
                <input 
                  type="number"
                  inputMode="numeric"
                  value={roundAmount}
                  onChange={(e) => setRoundAmount(e.target.value)}
                  placeholder="0"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl py-4 pl-6 pr-12 text-3xl font-mono text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                />
                <span className="absolute right-6 top-6 text-slate-500 font-bold">kr</span>
              </div>

              <Button 
                onClick={handleHandSubmit} 
                disabled={!selectedWinnerId || !roundAmount} 
                className="w-full py-4 text-lg shadow-xl shadow-emerald-900/20"
              >
                Spara Hand
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* --- RULES MODAL --- */}
      {showRulesModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
             <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950 rounded-t-2xl">
              <h3 className="text-xl font-bold text-white flex items-center">
                <BookOpen className="w-5 h-5 mr-2 text-emerald-500" />
                Regler & Info
              </h3>
              <button onClick={() => setShowRulesModal(false)} className="text-slate-400 hover:text-white"><X className="w-6 h-6" /></button>
            </div>
            <div className="p-6 overflow-y-auto space-y-8">
              
              <section>
                <h4 className="text-lg font-bold text-amber-400 mb-3 flex items-center">
                  <Gavel className="w-5 h-5 mr-2" /> 
                  Husregler (Gula Kort)
                </h4>
                <div className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
                  <ul className="list-disc list-inside space-y-2 text-slate-300 text-sm">
                    <li>Om man bryter mot etiketten får man ett <span className="text-amber-400 font-bold">GULT KORT</span>.</li>
                    <li>Vid <span className="text-white font-bold">3 gula kort</span> nollställs räknaren.</li>
                    <li>När räknaren nollställs måste syndaren betala <span className="text-emerald-400 font-bold">5 kr</span> till varje annan spelare.</li>
                    <li>Exempel på brott: Slowroll, splashar potten, pratar om handen medan den pågår (om man inte är med).</li>
                  </ul>
                </div>
              </section>

              <section>
                <h4 className="text-lg font-bold text-slate-200 mb-3">Poker Etikett</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-400">
                  <div className="bg-slate-800 p-3 rounded border border-slate-700">
                    <strong className="text-slate-200 block mb-1">Act in turn</strong>
                    Agera aldrig innan det är din tur.
                  </div>
                  <div className="bg-slate-800 p-3 rounded border border-slate-700">
                    <strong className="text-slate-200 block mb-1">Don't Splash</strong>
                    Kasta inte in markerna i en hög, stapla dem snyggt.
                  </div>
                  <div className="bg-slate-800 p-3 rounded border border-slate-700">
                    <strong className="text-slate-200 block mb-1">Visa båda eller ingen</strong>
                    Om du visar ett kort, måste du visa båda.
                  </div>
                  <div className="bg-slate-800 p-3 rounded border border-slate-700">
                    <strong className="text-slate-200 block mb-1">Respekt</strong>
                    Håna inte spelare som spelar dåligt (donators).
                  </div>
                </div>
              </section>

              <section>
                <h4 className="text-lg font-bold text-slate-200 mb-3">Hand Hierarki (Bäst till Sämst)</h4>
                <ol className="space-y-1 text-sm text-slate-300 list-decimal list-inside bg-slate-800 p-4 rounded-lg border border-slate-700">
                   <li><span className="text-emerald-400 font-bold">Royal Flush</span> (A-K-Q-J-10 i samma färg)</li>
                   <li><span className="text-emerald-400">Straight Flush</span> (Fem kort i följd i samma färg)</li>
                   <li><span className="text-white">Fyrtal</span> (Fyra kort av samma valör)</li>
                   <li><span className="text-white">Kåk</span> (Triss + Par)</li>
                   <li><span className="text-white">Färg</span> (Fem kort i samma färg)</li>
                   <li><span className="text-white">Stege</span> (Fem kort i följd)</li>
                   <li>Triss</li>
                   <li>Två Par</li>
                   <li>Par</li>
                   <li>Högt Kort</li>
                </ol>
              </section>

            </div>
          </div>
        </div>
      )}

      {/* --- REBUY MODAL --- */}
      {showRebuyModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 rounded-xl p-6 w-full max-w-md shadow-2xl border border-slate-700">
            <h3 className="text-xl font-bold text-white mb-4">Registrera Rebuy</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Spelare</label>
                <select 
                  value={selectedRebuyPlayerId} 
                  onChange={(e) => setSelectedRebuyPlayerId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white outline-none"
                >
                  <option value="">Välj spelare...</option>
                  {players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Belopp (kr)</label>
                <input 
                  type="number" 
                  value={rebuyAmount}
                  onChange={(e) => setRebuyAmount(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <Button variant="ghost" onClick={() => setShowRebuyModal(false)}>Avbryt</Button>
              <Button onClick={handleRebuy}>Spara Rebuy</Button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default GameDashboard;