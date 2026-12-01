import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { localBackend, supabase, supabaseBackend, supabaseConfigured, toAppUser, type AppUser, type Backend } from './lib/db';
import { DEFAULT_SETTINGS, WIDGETS, type Category, type Data, type Settings, type Table, type Transaction } from './lib/types';
import { pendingRecurrenceRows } from './lib/finance';
import { addDays, currentMonth, fmtMoney, todayISO, uid } from './lib/utils';

/* ===================== Autenticação ===================== */
interface AuthCtx {
  user: AppUser | null; loading: boolean;
  /** true quando o usuário chegou pelo link de "esqueci minha senha" e precisa definir uma nova */
  recovering: boolean;
  signIn(email: string, password: string): Promise<string | null>;
  signUp(name: string, email: string, password: string): Promise<{ error: string | null; needsConfirmation: boolean }>;
  resetPassword(email: string): Promise<string | null>;
  updatePassword(password: string): Promise<string | null>;
  signInDemo(): void; signOut(): Promise<void>;
}

/** Traduz as mensagens de erro mais comuns do Supabase Auth. */
function authError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada e o spam).';
  if (m.includes('user already registered')) return 'Já existe uma conta com este e-mail. Entre ou recupere a senha.';
  if (m.includes('password should be at least')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (m.includes('unable to validate email') || m.includes('invalid format')) return 'E-mail inválido.';
  if (m.includes('rate limit') || m.includes('security purposes')) return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
  if (m.includes('same password') || m.includes('should be different')) return 'A nova senha precisa ser diferente da anterior.';
  return msg;
}
const AuthContext = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(AuthContext);
const DEMO_FLAG = 'financas-demo-login';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!supabase) {
      if (localStorage.getItem(DEMO_FLAG)) setUser({ id: 'demo', name: 'Modo demonstração', email: 'dados salvos neste navegador', demo: true });
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session ? toAppUser(data.session.user) : null);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setUser((prev) => {
        const next = session ? toAppUser(session.user) : null;
        return prev?.id === next?.id ? prev : next;
      });
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthCtx>(() => ({
    user, loading, recovering,
    async signIn(email, password) {
      if (!supabase) return 'Supabase não configurado.';
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      return error ? authError(error.message) : null;
    },
    async signUp(name, email, password) {
      if (!supabase) return { error: 'Supabase não configurado.', needsConfirmation: false };
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(), password,
        options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin },
      });
      if (error) return { error: authError(error.message), needsConfirmation: false };
      // Com "Confirm email" ativo no Supabase, não vem sessão até o usuário clicar no link.
      // Se o e-mail já existe, o Supabase devolve um usuário sem identidades (sem revelar isso como erro).
      if (data.user && data.user.identities?.length === 0) return { error: authError('user already registered'), needsConfirmation: false };
      return { error: null, needsConfirmation: !data.session };
    },
    async resetPassword(email) {
      if (!supabase) return 'Supabase não configurado.';
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      return error ? authError(error.message) : null;
    },
    async updatePassword(password) {
      if (!supabase) return 'Supabase não configurado.';
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return authError(error.message);
      setRecovering(false);
      return null;
    },
    signInDemo() {
      localStorage.setItem(DEMO_FLAG, '1');
      setUser({ id: 'demo', name: 'Modo demonstração', email: 'dados salvos neste navegador', demo: true });
    },
    async signOut() {
      if (supabase) await supabase.auth.signOut();
      localStorage.removeItem(DEMO_FLAG);
      setUser(null);
    },
  }), [user, loading, recovering]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/* ===================== Dados ===================== */
export interface TxModalState { initial: Partial<Transaction>; editing: boolean }
interface Toast { id: string; text: string; kind: 'ok' | 'error' }

interface StoreCtx {
  user: AppUser; backend: Backend; data: Data; settings: Settings; loaded: boolean;
  month: string; setMonth(m: string): void;
  add(table: Table, rows: object | object[]): Promise<void>;
  patch(table: Table, ids: string | string[], patch: object): Promise<void>;
  remove(table: Table, ids: string | string[]): Promise<void>;
  saveSettings(p: Partial<Settings>): Promise<void>;
  reload(): Promise<void>;
  markGenerated(recurrenceId: string, date: string): void;
  toast(text: string, kind?: 'ok' | 'error'): void;
  txModal: TxModalState | null;
  openTx(initial?: Partial<Transaction>): void;
  closeTx(): void;
  money(v: number, currency?: string): string;
}
const StoreContext = createContext<StoreCtx>(null!);
export const useStore = () => useContext(StoreContext);

const EMPTY: Data = { accounts: [], cards: [], categories: [], tags: [], recurrences: [], transactions: [], budgets: [], goals: [], goal_entries: [] };

function defaultCategories(): Category[] {
  const mk = (kind: 'income' | 'expense', name: string, icon: string, color: string, parent_id: string | null = null): Category =>
    ({ id: uid(), name, kind, icon, color, parent_id, archived: false });
  const food = mk('expense', 'Alimentação', '🍔', '#f97316');
  const home = mk('expense', 'Casa', '🏠', '#1d4ed8');
  const transport = mk('expense', 'Transporte', '🚗', '#0ea5e9');
  return [
    food, mk('expense', 'Mercado', '🛒', '#f97316', food.id), mk('expense', 'Restaurante', '🍕', '#f97316', food.id),
    home, mk('expense', 'Aluguel', '🏠', '#1d4ed8', home.id), mk('expense', 'Contas de casa', '💡', '#1d4ed8', home.id),
    transport, mk('expense', 'Combustível', '⛽', '#0ea5e9', transport.id), mk('expense', 'Transporte público', '🚌', '#0ea5e9', transport.id),
    mk('expense', 'Saúde', '💊', '#16a34a'), mk('expense', 'Educação', '🎓', '#6366f1'), mk('expense', 'Lazer', '🎮', '#db2777'),
    mk('expense', 'Compras', '🛍️', '#9333ea'), mk('expense', 'Roupas', '👕', '#e11d48'), mk('expense', 'Assinaturas', '📱', '#14b8a6'),
    mk('expense', 'Viagem', '✈️', '#eab308'), mk('expense', 'Pets', '🐶', '#78350f'), mk('expense', 'Presentes', '🎁', '#dc2626'),
    mk('expense', 'Impostos e taxas', '🧾', '#64748b'), mk('expense', 'Outros', '📦', '#64748b'),
    mk('income', 'Salário', '💼', '#16a34a'), mk('income', 'Freelance', '🧑‍💻', '#14b8a6'), mk('income', 'Investimentos', '📈', '#1d4ed8'),
    mk('income', 'Presente', '🎁', '#db2777'), mk('income', 'Outras receitas', '💰', '#64748b'),
  ];
}

export function StoreProvider({ user, children }: { user: AppUser; children: ReactNode }) {
  const backend = useMemo(() => (user.demo || !supabase ? localBackend() : supabaseBackend(supabase, user.id)), [user]);
  const [data, setData] = useState<Data>(EMPTY);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(currentMonth());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [txModal, setTxModal] = useState<TxModalState | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const toast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    const id = uid();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 2500);
  }, []);

  // Evita carregamento/seed em dobro (React StrictMode roda efeitos duas vezes).
  const inflight = useRef<Promise<void> | null>(null);
  const reload = useCallback(() => {
    inflight.current ??= doLoad().finally(() => { inflight.current = null; });
    return inflight.current;
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps

  const doLoad = async () => {
    try {
      const { data: d, settings: s } = await backend.loadAll();
      const merged: Settings = { ...DEFAULT_SETTINGS, ...(s || {}) };
      // garante que widgets novos apareçam
      for (const w of WIDGETS) if (!merged.widgets.some((x) => x.id === w.id)) merged.widgets = [...merged.widgets, { id: w.id, visible: true }];
      if (!merged.seeded) {
        if (d.categories.length === 0) {
          const cats = defaultCategories();
          await backend.insert('categories', cats);
          d.categories = cats;
        }
        if (d.accounts.length === 0) {
          const acc = { id: uid(), name: 'Carteira', kind: 'wallet', initial_balance: 0, currency: 'BRL', color: '#16a34a', icon: '👛', include_in_total: true, favorite: true, archived: false };
          await backend.insert('accounts', [acc]);
          d.accounts = [acc];
        }
        merged.seeded = true;
        await backend.saveSettings(merged);
      }
      setData(d);
      setSettings(merged);
      setLoaded(true);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => { reload(); }, [reload]);

  const fail = useCallback((e: unknown) => {
    toast(`Erro ao salvar: ${(e as Error).message}`, 'error');
    reload();
  }, [toast, reload]);

  const add = useCallback(async (table: Table, rows: object | object[]) => {
    const list = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ ...r, id: (r as { id?: string }).id || uid() }));
    if (!list.length) return;
    setData((d) => ({ ...d, [table]: [...d[table], ...list] }));
    try { await backend.insert(table, list); } catch (e) { fail(e); }
  }, [backend, fail]);

  const patch = useCallback(async (table: Table, ids: string | string[], p: object) => {
    const list = Array.isArray(ids) ? ids : [ids];
    if (!list.length) return;
    const set = new Set(list);
    setData((d) => ({ ...d, [table]: (d[table] as { id: string }[]).map((r) => (set.has(r.id) ? { ...r, ...p } : r)) }));
    try { await backend.update(table, list, p); } catch (e) { fail(e); }
  }, [backend, fail]);

  const remove = useCallback(async (table: Table, ids: string | string[]) => {
    const list = Array.isArray(ids) ? ids : [ids];
    if (!list.length) return;
    const set = new Set(list);
    setData((d) => ({ ...d, [table]: (d[table] as { id: string }[]).filter((r) => !set.has(r.id)) }));
    try { await backend.remove(table, list); } catch (e) { fail(e); }
  }, [backend, fail]);

  const saveSettings = useCallback(async (p: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...p };
    setSettings(next);
    try { await backend.saveSettings(next); } catch (e) { fail(e); }
  }, [backend, fail]);

  // Recorrências: gera os lançamentos fixos até o mês visualizado (ou o atual).
  const generated = useRef(new Set<string>());
  useEffect(() => {
    if (!loaded) return;
    const upTo = month > currentMonth() ? month : currentMonth();
    const rows = pendingRecurrenceRows(data, upTo).filter((r) => !generated.current.has(`${r.recurrence_id}|${r.date}`));
    if (!rows.length) return;
    rows.forEach((r) => generated.current.add(`${r.recurrence_id}|${r.date}`));
    add('transactions', rows);
  }, [loaded, month, data.recurrences, data.transactions, add]);

  // Lembretes por notificação do navegador (uma vez por dia).
  useEffect(() => {
    if (!loaded || !settings.notifications || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const today = todayISO();
    const k = 'financas-last-reminder';
    if (localStorage.getItem(k) === today) return;
    localStorage.setItem(k, today);
    const tomorrow = addDays(today, 1);
    const due = data.transactions.filter((t) => !t.paid && !t.card_id && !t.ignored && t.type !== 'transfer' && t.date <= tomorrow && (t.reminder || t.date < today));
    if (due.length) {
      const total = due.reduce((a, t) => a + t.amount, 0);
      new Notification('Finanças: contas pendentes', { body: `${due.length} lançamento(s) pendente(s) até amanhã, total ${fmtMoney(total, settings.currency)}.`, icon: '/icons/icon-192.png' });
    }
  }, [loaded, settings.notifications, data.transactions, settings.currency]);

  const money = useCallback((v: number, currency?: string) => (settings.hideBalance ? '••••••' : fmtMoney(v, currency || settings.currency)), [settings.hideBalance, settings.currency]);

  const value: StoreCtx = {
    user, backend, data, settings, loaded, month, setMonth, add, patch, remove, saveSettings, reload, toast,
    markGenerated: (rid, date) => { generated.current.add(`${rid}|${date}`); },
    txModal,
    openTx: (initial = {}) => setTxModal({ initial, editing: Boolean(initial.id) }),
    closeTx: () => setTxModal(null),
    money,
  };

  if (error && !loaded) {
    return (
      <div className="min-h-dvh grid place-items-center p-6">
        <div className="card max-w-md p-6 text-center space-y-3">
          <p className="font-semibold text-lg">Não foi possível carregar seus dados</p>
          <p className="text-sm text-slate-500 break-words">{error}</p>
          <p className="text-xs text-slate-400">Se as tabelas ainda não existem, rode o arquivo supabase/schema.sql no SQL Editor do Supabase.</p>
          <button className="btn btn-primary" onClick={reload}>Tentar de novo</button>
        </div>
      </div>
    );
  }

  return (
    <StoreContext.Provider value={value}>
      {children}
      <div className="fixed z-[80] left-1/2 -translate-x-1/2 bottom-24 md:bottom-6 flex flex-col gap-2 items-center pointer-events-none">
        {toasts.map((t) => (
          <div key={t.id} className={`px-4 py-2 rounded-xl shadow-lg text-sm text-white ${t.kind === 'error' ? 'bg-red-600' : 'bg-slate-900'}`}>{t.text}</div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export { supabaseConfigured };
