import React, { useState } from 'react';
import { Player } from '../types';
import { generateId } from '../utils';
import Button from './Button';
import { UserPlus, Play, Trash2, DollarSign } from 'lucide-react';

interface PlayerSetupProps {
  onStartGame: (players: Player[]) => void;
}

const PlayerSetup: React.FC<PlayerSetupProps> = ({ onStartGame }) => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [newName, setNewName] = useState('');
  const [initialBuyIn, setInitialBuyIn] = useState('200');

  const addPlayer = () => {
    if (!newName.trim()) return;
    
    const buyIn = parseInt(initialBuyIn) || 0;
    
    const newPlayer: Player = {
      id: generateId(),
      name: newName.trim(),
      totalBuyIn: buyIn,
      currentStack: buyIn,
      yellowCards: 0,
      isActive: true,
      handsWon: 0,
      handsPlayed: 0,
      penaltiesPaid: 0,
    };

    setPlayers([...players, newPlayer]);
    setNewName('');
  };

  const removePlayer = (id: string) => {
    setPlayers(players.filter(p => p.id !== id));
  };

  const handleStart = () => {
    if (players.length >= 2) {
      onStartGame(players);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6 bg-slate-800 rounded-xl shadow-2xl border border-slate-700">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-emerald-400 mb-2">Setup Poker Night</h1>
        <p className="text-slate-400">Lägg till spelare och deras start-buyin för att börja tracka.</p>
      </div>

      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="flex-1">
          <label className="block text-sm font-medium text-slate-300 mb-1">Spelarnamn</label>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
            placeholder="T.ex. Kalle"
            className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>
        <div className="w-full md:w-32">
          <label className="block text-sm font-medium text-slate-300 mb-1">Buy-in (kr)</label>
          <div className="relative">
            <span className="absolute left-3 top-2 text-slate-500">kr</span>
            <input
              type="number"
              value={initialBuyIn}
              onChange={(e) => setInitialBuyIn(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
              className="w-full bg-slate-900 border border-slate-600 rounded-lg pl-8 pr-4 py-2 text-white focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
        </div>
        <div className="flex items-end">
          <Button onClick={addPlayer} disabled={!newName.trim()} className="w-full md:w-auto">
            <UserPlus className="w-5 h-5 mr-2" />
            Lägg till
          </Button>
        </div>
      </div>

      {players.length > 0 && (
        <div className="bg-slate-900 rounded-lg overflow-hidden mb-8">
          <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex justify-between items-center">
            <h3 className="font-semibold text-slate-200">Spelare ({players.length})</h3>
            <span className="text-sm text-slate-500">Totalt på bordet: {players.reduce((acc, p) => acc + p.totalBuyIn, 0)} kr</span>
          </div>
          <ul className="divide-y divide-slate-800">
            {players.map((player) => (
              <li key={player.id} className="flex items-center justify-between px-4 py-3 hover:bg-slate-800/50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-900/50 flex items-center justify-center text-emerald-400 font-bold border border-emerald-800">
                    {player.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-medium text-slate-200">{player.name}</p>
                    <p className="text-xs text-slate-500 flex items-center">
                      <DollarSign className="w-3 h-3 mr-1" />
                      Buy-in: {player.totalBuyIn} kr
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => removePlayer(player.id)}
                  className="text-slate-500 hover:text-red-400 p-2 rounded-full hover:bg-red-400/10 transition-colors"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex justify-end pt-4 border-t border-slate-700">
        <Button 
          size="lg" 
          onClick={handleStart} 
          disabled={players.length < 2}
          className="w-full md:w-auto shadow-lg shadow-emerald-900/20"
        >
          <Play className="w-5 h-5 mr-2" />
          Starta Spel
        </Button>
      </div>
    </div>
  );
};

export default PlayerSetup;