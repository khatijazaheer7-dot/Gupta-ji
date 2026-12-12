export type Language = 'en' | 'hi';

export type GameId = 'color' | 'aviator' | '777' | '555' | 'big_small';

export type AppView = 'lobby' | 'wallet' | 'fairplay' | 'admin';

export interface UserProfile {
  id: string;
  mobile: string;
  displayName: string;
  balance: number;
  status: 'active' | 'frozen' | string;
  ageVerified: boolean;
  dailyBetLimit: number;
  dailySpent: number;
  selfExcludedUntil: string | null;
  preferredLang: Language | string;
  createdAt: string;
}

export interface FairPlayProof {
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

export interface GameRoundRecord {
  id: string;
  user_id: string;
  game_type: GameId;
  bet_amount: number;
  selection: string;
  outcome: string;
  multiplier: number;
  payout: number;
  server_seed: string;
  server_seed_hash: string;
  client_seed: string;
  nonce: number;
  created_at: string;
  mobile?: string;
  display_name?: string;
}

export interface DepositRequestItem {
  id: string;
  user_id: string;
  amount: number;
  utr_ref: string;
  upi_id: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at: string;
  reviewed_at: string | null;
  mobile?: string;
  display_name?: string;
}

export interface WithdrawalRequestItem {
  id: string;
  user_id: string;
  amount: number;
  upi_id: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at: string;
  reviewed_at: string | null;
  mobile?: string;
  display_name?: string;
}

export interface TransactionItem {
  id: string;
  user_id: string;
  type: string;
  amount: number;
  balance_after: number;
  reference_id: string;
  note: string;
  created_at: string;
  mobile?: string;
  display_name?: string;
}

export interface WalletSummary {
  balance: number;
  upiId: string;
  upiName: string;
  minDeposit: number;
  minWithdrawal: number;
  deposits: DepositRequestItem[];
  withdrawals: WithdrawalRequestItem[];
  transactions: TransactionItem[];
}

export interface AdminDashboardData {
  metrics: {
    totalUsers: number;
    totalBalance: number;
    totalRounds: number;
    totalWagered: number;
    totalPayout: number;
    pendingDeposits: number;
    pendingWithdrawals: number;
  };
  users: UserProfile[];
  deposits: DepositRequestItem[];
  withdrawals: WithdrawalRequestItem[];
  rounds: GameRoundRecord[];
  transactions: TransactionItem[];
  settings: Record<string, string>;
}
