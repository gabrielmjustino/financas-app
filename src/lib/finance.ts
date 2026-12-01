import type { Account, Card, Category, Data, Recurrence, Settings, Transaction } from './types';
import { addDays, addMonths, dayInMonth, dayOf, endOfMonth, monthOf, parseISO, round2, sum, todayISO, toISO } from './utils';

/* ---------------- Moedas ---------------- */
export const toMain = (amount: number, currency: string | null | undefined, s: Settings) => {
  if (!currency || currency === s.currency) return amount;
  const rate = s.rates[currency];
  if (!rate) return amount;
  if (s.currency === 'BRL') return amount * rate;
  const mainRate = s.rates[s.currency];
  return mainRate ? (amount * rate) / mainRate : amount;
};

/* ---------------- Contas ---------------- */
/** Efeito do lançamento no saldo de uma conta. */
export function accountEffect(t: Transaction, accountId: string): number {
  if (t.ignored) return 0;
  switch (t.type) {
    case 'income':
      return t.account_id === accountId && !t.card_id ? t.amount : 0;
    case 'expense':
      return t.account_id === accountId && !t.card_id ? -t.amount : 0;
    case 'transfer':
      return (t.account_id === accountId ? -t.amount : 0) + (t.to_account_id === accountId ? t.amount : 0);
    case 'invoice_payment':
      return t.account_id === accountId ? -t.amount : 0;
  }
}

/** Saldo atual (somente lançamentos pagos até a data) ou previsto (todos até a data). */
export function accountBalance(data: Data, acc: Account, opts: { until?: string; projected?: boolean } = {}) {
  const until = opts.until ?? todayISO();
  let bal = acc.initial_balance;
  for (const t of data.transactions) {
    if (t.date > until) continue;
    if (!opts.projected && !t.paid) continue;
    bal += accountEffect(t, acc.id);
  }
  return round2(bal);
}

export function totalBalance(data: Data, s: Settings, opts: { until?: string; projected?: boolean } = {}) {
  return round2(
    data.accounts
      .filter((a) => !a.archived && a.include_in_total)
      .reduce((tot, a) => tot + toMain(accountBalance(data, a, opts), a.currency, s), 0),
  );
}

/* ---------------- Cartões ---------------- */
/** Mês de fechamento da fatura em que cai uma compra (compra no dia do fechamento ou depois → próxima fatura). */
export const invoiceMonthFor = (card: Card, dateISO: string) =>
  dayOf(dateISO) >= card.closing_day ? addMonths(monthOf(dateISO), 1) : monthOf(dateISO);

export const invoiceClosingDate = (card: Card, invMonth: string) => dayInMonth(invMonth, card.closing_day);
export const invoiceDueDate = (card: Card, invMonth: string) =>
  dayInMonth(card.due_day > card.closing_day ? invMonth : addMonths(invMonth, 1), card.due_day);
/** Fatura que vence no mês informado. */
export const invoiceMonthDueIn = (card: Card, month: string) => (card.due_day > card.closing_day ? month : addMonths(month, -1));

export type InvoiceStatus = 'open' | 'closed' | 'overdue' | 'paid' | 'future' | 'empty';
export interface Invoice {
  card: Card; month: string; items: Transaction[]; total: number; paid: number; remaining: number;
  closing: string; due: string; status: InvoiceStatus; payments: Transaction[];
}

export function cardInvoice(data: Data, card: Card, invMonth: string): Invoice {
  const items = data.transactions.filter(
    (t) => t.card_id === card.id && t.invoice_month === invMonth && (t.type === 'expense' || t.type === 'income') && !t.ignored,
  );
  const payments = data.transactions.filter((t) => t.type === 'invoice_payment' && t.card_id === card.id && t.invoice_month === invMonth);
  const total = sum(items.map((t) => (t.type === 'expense' ? t.amount : -t.amount)));
  const paid = sum(payments.map((p) => p.amount));
  const remaining = round2(Math.max(0, total - paid));
  const closing = invoiceClosingDate(card, invMonth);
  const due = invoiceDueDate(card, invMonth);
  const today = todayISO();
  let status: InvoiceStatus;
  if (items.length === 0 && payments.length === 0) status = 'empty';
  else if (total > 0 && remaining <= 0.009) status = 'paid';
  else if (today > due) status = remaining > 0 ? 'overdue' : 'paid';
  else if (today >= closing) status = 'closed';
  else if (invMonth === invoiceMonthFor(card, today)) status = 'open';
  else status = 'future';
  return { card, month: invMonth, items, payments, total, paid, remaining, closing, due, status };
}

export const currentInvoiceMonth = (card: Card) => invoiceMonthFor(card, todayISO());

/** Limite comprometido: tudo que foi gasto no cartão e ainda não foi pago. */
export function cardUsed(data: Data, card: Card) {
  let used = 0;
  for (const t of data.transactions) {
    if (t.card_id !== card.id || t.ignored) continue;
    if (t.type === 'expense') used += t.amount;
    else if (t.type === 'income' || t.type === 'invoice_payment') used -= t.amount;
  }
  return round2(Math.max(0, used));
}

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  open: 'Aberta', closed: 'Fechada', overdue: 'Vencida', paid: 'Paga', future: 'Futura', empty: 'Sem lançamentos',
};

/* ---------------- Totais do mês ---------------- */
export function inMonth(t: Transaction, month: string) {
  return t.date.startsWith(month);
}

export function monthTotals(data: Data, month: string, s: Settings) {
  let income = 0, expense = 0, incomePaid = 0, expensePaid = 0;
  const accCur = new Map(data.accounts.map((a) => [a.id, a.currency]));
  for (const t of data.transactions) {
    if (t.ignored || !inMonth(t, month)) continue;
    const v = toMain(t.amount, t.account_id ? accCur.get(t.account_id) : s.currency, s);
    if (t.type === 'income' && !t.card_id) {
      income += v;
      if (t.paid) incomePaid += v;
    } else if (t.type === 'expense') {
      expense += v;
      if (t.paid || t.card_id) expensePaid += v;
    }
  }
  return { income: round2(income), expense: round2(expense), incomePaid: round2(incomePaid), expensePaid: round2(expensePaid), balance: round2(income - expense) };
}

/* ---------------- Categorias ---------------- */
export const rootCategoryId = (cats: Category[], id: string | null) => {
  if (!id) return null;
  const c = cats.find((x) => x.id === id);
  return c?.parent_id ?? id;
};

export function byCategory(data: Data, month: string | { from: string; to: string }, kind: 'income' | 'expense', opts: { rollup?: boolean } = {}) {
  const map = new Map<string | null, number>();
  const inRange = (t: Transaction) => (typeof month === 'string' ? inMonth(t, month) : t.date >= month.from && t.date <= month.to);
  for (const t of data.transactions) {
    if (t.ignored || t.type !== kind || !inRange(t)) continue;
    if (kind === 'income' && t.card_id) continue;
    const key = opts.rollup === false ? t.category_id : rootCategoryId(data.categories, t.category_id);
    map.set(key, (map.get(key) || 0) + t.amount);
  }
  return [...map.entries()]
    .map(([id, value]) => ({ id, value: round2(value), category: data.categories.find((c) => c.id === id) }))
    .sort((a, b) => b.value - a.value);
}

/* ---------------- Orçamentos ---------------- */
export function budgetsForMonth(data: Data, month: string) {
  // Orçamento específico do mês tem prioridade sobre o "todos os meses".
  const result = new Map<string | null, { amount: number; id: string; repeating: boolean }>();
  for (const b of data.budgets) if (b.month === null) result.set(b.category_id, { amount: b.amount, id: b.id, repeating: true });
  for (const b of data.budgets) if (b.month === month) result.set(b.category_id, { amount: b.amount, id: b.id, repeating: false });
  return result;
}

/* ---------------- Recorrências ---------------- */
export function nextDate(r: Recurrence, iso: string, startDay: number): string {
  switch (r.frequency) {
    case 'daily': return addDays(iso, 1);
    case 'weekly': return addDays(iso, 7);
    case 'biweekly': return addDays(iso, 14);
    case 'yearly': return dayInMonth(addMonths(monthOf(iso), 12), startDay);
    default: return dayInMonth(addMonths(monthOf(iso), 1), startDay);
  }
}

export function occurrences(r: Recurrence, upTo: string): string[] {
  const out: string[] = [];
  const startDay = dayOf(r.start_date);
  const end = r.end_date && r.end_date < upTo ? r.end_date : upTo;
  let d = r.start_date;
  let guard = 0;
  while (d <= end && guard++ < 2000) {
    if (!r.skipped_dates.includes(d)) out.push(d);
    d = nextDate(r, d, startDay);
  }
  return out;
}

/** Gera os lançamentos de recorrências que ainda não existem até o fim do mês informado. */
export function pendingRecurrenceRows(data: Data, upToMonth: string): Transaction[] {
  const upTo = endOfMonth(upToMonth);
  const existing = new Set(data.transactions.filter((t) => t.recurrence_id).map((t) => `${t.recurrence_id}|${t.date}`));
  const rows: Transaction[] = [];
  for (const r of data.recurrences) {
    if (!r.active) continue;
    const card = r.card_id ? data.cards.find((c) => c.id === r.card_id) : undefined;
    for (const d of occurrences(r, upTo)) {
      if (existing.has(`${r.id}|${d}`)) continue;
      rows.push(blankTx({
        type: r.type, description: r.description, amount: r.amount, date: d,
        paid: !!card, account_id: r.account_id, to_account_id: r.to_account_id, card_id: r.card_id,
        invoice_month: card ? invoiceMonthFor(card, d) : null, category_id: r.category_id,
        tag_ids: r.tag_ids, notes: r.notes, recurrence_id: r.id,
      }));
    }
  }
  return rows;
}

export function blankTx(p: Partial<Transaction>): Transaction {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()),
    type: 'expense', description: '', amount: 0, date: todayISO(), paid: true,
    account_id: null, to_account_id: null, card_id: null, invoice_month: null, category_id: null,
    tag_ids: [], notes: null, recurrence_id: null, installment_group: null, installment_number: null,
    installment_total: null, ignored: false, favorite: false, reminder: false, currency: null,
    original_amount: null, exchange_rate: null, attachments: [],
    ...p,
  };
}

/* ---------------- Evolução ---------------- */
export function monthlySeries(data: Data, s: Settings, months: string[]) {
  return months.map((m) => {
    const t = monthTotals(data, m, s);
    return { month: m, income: t.income, expense: t.expense, balance: t.balance, total: totalBalance(data, s, { until: endOfMonth(m), projected: true }) };
  });
}

export const lastMonths = (end: string, n: number) => Array.from({ length: n }, (_, i) => addMonths(end, i - n + 1));

export function txLabel(t: Transaction) {
  const base = t.description || '(sem descrição)';
  return t.installment_total && t.installment_total > 1 ? `${base} (${t.installment_number}/${t.installment_total})` : base;
}

export const isOverdue = (t: Transaction) => !t.paid && !t.card_id && t.type !== 'transfer' && t.date < todayISO();

export const weekStart = (iso: string) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() - d.getDay());
  return toISO(d);
};
