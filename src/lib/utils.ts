export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const parseISO = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d || 1);
};
export const monthOf = (iso: string) => iso.slice(0, 7);
export const currentMonth = () => monthOf(todayISO());
export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const addDays = (iso: string, n: number) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};
/** Data no mês com o dia limitado ao último dia do mês (ex.: dia 31 em fevereiro). */
export const dayInMonth = (month: string, day: number) => `${month}-${pad(Math.min(day, daysInMonth(month)))}`;
export const endOfMonth = (month: string) => dayInMonth(month, 31);
export const dayOf = (iso: string) => Number(iso.slice(8, 10));
export const monthDiff = (a: string, b: string) => {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
};

export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
export const monthShort = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS_SHORT[m - 1]}/${String(y).slice(2)}`;
};
export const fmtDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const fmtDayHeader = (iso: string) => {
  const d = parseISO(iso);
  const t = todayISO();
  if (iso === t) return 'Hoje';
  if (iso === addDays(t, -1)) return 'Ontem';
  if (iso === addDays(t, 1)) return 'Amanhã';
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()].toLowerCase()}`;
};

export const fmtMoney = (v: number, currency = 'BRL') => {
  try {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(v || 0);
  } catch {
    return `${currency} ${(v || 0).toFixed(2)}`;
  }
};

/** Aceita "1.234,56", "1234.56", "R$ 10" etc. */
export const parseMoney = (s: string | number): number => {
  if (typeof s === 'number') return s;
  let t = s.replace(/[^\d,.-]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
};
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const sum = (arr: number[]) => round2(arr.reduce((a, b) => a + b, 0));

export const CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'ARS', 'CLP', 'UYU', 'JPY', 'CAD', 'AUD', 'CHF', 'MXN'];

export const COLORS = ['#1d4ed8', '#0ea5e9', '#14b8a6', '#16a34a', '#84cc16', '#eab308', '#f97316', '#dc2626', '#e11d48', '#db2777', '#9333ea', '#6366f1', '#64748b', '#78350f'];
export const EMOJIS = ['🏦', '💳', '👛', '💰', '📈', '🍔', '🛒', '🚗', '⛽', '🏠', '💡', '💧', '📱', '🌐', '🎓', '📚', '💊', '🏥', '🏋️', '🎮', '🎬', '✈️', '🏖️', '👕', '👟', '💄', '🎁', '🐶', '👶', '🧾', '🔧', '🚌', '🍺', '☕', '🍕', '💼', '💻', '🧑‍💻', '🏷️', '🎯', '🚀', '🏍️', '🎵', '💍', '🌱', '⚽', '🧹', '📦', '💸', '🪙'];

export const cls = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ');
