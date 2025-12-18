import React, { useState, useEffect } from 'react';
import { GameState, Player, Transaction } from './types';
import PlayerSetup from './components/PlayerSetup';
import GameDashboard from './components/GameDashboard';
import GameSummary from './components/GameSummary';
import { Github } from 'lucide-react';

const STORAGE_KEY = 'poker_tracker_state';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to load state', e);
      }
    }
    return {
      players: [],
      transactions: [],
      status: 'SETUP',
      startTime: Date.now(),
    };
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(gameState));
  }, [gameState]);

  const handleStartGame = (initialPlayers: Player[]) => {
    setGameState({
      ...gameState,
      players: initialPlayers,
      status: 'PLAYING',
      startTime: Date.now(),
    });
  };

  const updateGame = (updatedPlayers: Player[], transaction: Transaction) => {
    setGameState(prev => ({
      ...prev,
      players: updatedPlayers,
      transactions: [...prev.transactions, transaction]
    }));
  };

  const handleEndGame = () => {
    setGameState(prev => ({
      ...prev,
      status: 'SUMMARY',
      endTime: Date.now()
    }));
  };

  const handleRestart = () => {
    setGameState({
      players: [],
      transactions: [],
      status: 'SETUP',
      startTime: Date.now(),
    });
    localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-emerald-500/30">
      
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/50 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-emerald-600 rounded-lg flex items-center justify-center transform rotate-3">
              <span className="text-white font-bold text-lg">♠</span>
            </div>
            <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
              PokerBud
            </span>
          </div>
          <a 
            href="https://github.com" 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-slate-500 hover:text-white transition-colors"
          >
            <Github className="w-6 h-6" />
          </a>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {gameState.status === 'SETUP' && (
          <PlayerSetup onStartGame={handleStartGame} />
        )}
        
        {gameState.status === 'PLAYING' && (
          <GameDashboard 
            players={gameState.players} 
            transactions={gameState.transactions}
            updateGameState={updateGame} 
            onEndGame={handleEndGame} 
          />
        )}
        
        {gameState.status === 'SUMMARY' && (
          <GameSummary 
            players={gameState.players} 
            transactions={gameState.transactions} 
            onRestart={handleRestart} 
          />
        )}
      </main>

    </div>
  );
};

export default App;