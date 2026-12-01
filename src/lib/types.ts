export type TxType = 'income' | 'expense' | 'transfer' | 'invoice_payment';
export type Frequency = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export interface Attachment { name: string; path: string; url?: string }

export interface Account {
  id: string; name: string; kind: string; initial_balance: number; currency: string;
  color: string; icon: string; include_in_total: boolean; favorite: boolean; archived: boolean;
}
export interface Card {
  id: string; name: string; brand: string; credit_limit: number; closing_day: number; due_day: number;
  account_id: string | null; color: string; is_default: boolean; archived: boolean;
}
export interface Category {
  id: string; name: string; kind: 'income' | 'expense'; parent_id: string | null;
  color: string; icon: string; archived: boolean;
}
export interface Tag { id: string; name: string; color: string }
export interface Recurrence {
  id: string; type: TxType; description: string; amount: number; frequency: Frequency;
  start_date: string; end_date: string | null; skipped_dates: string[];
  account_id: string | null; to_account_id: string | null; card_id: string | null;
  category_id: string | null; tag_ids: string[]; notes: string | null; active: boolean;
}
export interface Transaction {
  id: string; type: TxType; description: string; amount: number; date: string; paid: boolean;
  account_id: string | null; to_account_id: string | null; card_id: string | null;
  invoice_month: string | null; category_id: string | null; tag_ids: string[]; notes: string | null;
  recurrence_id: string | null; installment_group: string | null;
  installment_number: number | null; installment_total: number | null;
  ignored: boolean; favorite: boolean; reminder: boolean;
  currency: string | null; original_amount: number | null; exchange_rate: number | null;
  attachments: Attachment[]; created_at?: string;
}
export interface Budget { id: string; category_id: string | null; month: string | null; amount: number }
export interface Goal { id: string; name: string; target: number; deadline: string | null; color: string; icon: string; done: boolean }
export interface GoalEntry { id: string; goal_id: string; amount: number; date: string; note: string | null }

export interface Widget { id: string; visible: boolean }
export interface Settings {
  currency: string;
  rates: Record<string, number>;
  hideBalance: boolean;
  widgets: Widget[];
  travel: { active: boolean; name: string; currency: string; rate: number; tagId: string | null } | null;
  notifications: boolean;
  seeded: boolean;
}

export interface Data {
  accounts: Account[]; cards: Card[]; categories: Category[]; tags: Tag[];
  recurrences: Recurrence[]; transactions: Transaction[]; budgets: Budget[];
  goals: Goal[]; goal_entries: GoalEntry[];
}
export type Table = keyof Data;
export const TABLES: Table[] = ['accounts', 'cards', 'categories', 'tags', 'recurrences', 'transactions', 'budgets', 'goals', 'goal_entries'];

export const WIDGETS: { id: string; label: string }[] = [
  { id: 'summary', label: 'Resumo do mês' },
  { id: 'accounts', label: 'Contas' },
  { id: 'cards', label: 'Cartões de crédito' },
  { id: 'pending', label: 'Pendências' },
  { id: 'expensesByCategory', label: 'Despesas por categoria' },
  { id: 'balance', label: 'Balanço mensal' },
  { id: 'planning', label: 'Planejamento' },
  { id: 'goals', label: 'Objetivos' },
];

export const DEFAULT_SETTINGS: Settings = {
  currency: 'BRL',
  rates: { USD: 5.4, EUR: 5.9, GBP: 6.9, ARS: 0.006 },
  hideBalance: false,
  widgets: WIDGETS.map((w) => ({ id: w.id, visible: true })),
  travel: null,
  notifications: false,
  seeded: false,
};
