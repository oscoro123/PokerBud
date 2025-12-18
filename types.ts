export type TransactionType = 'BUY_IN' | 'HAND' | 'PENALTY_YELLOW' | 'CASH_OUT' | 'ROUND_PASS' | 'PLAYER_LEAVE';

export interface Transaction {
  id: string;
  timestamp: number;
  type: TransactionType;
  description: string;
  amount: number;
  fromPlayerIds: string[]; // Players losing money
  toPlayerId?: string;     // Player gaining money
}

export interface Player {
  id: string;
  name: string;
  totalBuyIn: number;
  currentStack: number;
  yellowCards: number;
  isActive: boolean;
  handsWon: number;
  handsPlayed: number; // New field to track rounds per person
  penaltiesPaid: number;
}

export interface GameState {
  players: Player[];
  transactions: Transaction[];
  status: 'SETUP' | 'PLAYING' | 'SUMMARY';
  startTime: number;
  endTime?: number;
}

export interface ChartDataPoint {
  name: string; // Round or Time
  [playerKey: string]: number | string; // Dynamic keys for each player's stack/profit
}