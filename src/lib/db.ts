import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { TABLES, type Data, type Settings, type Table } from './types';

/**
 * Aceita a URL do projeto mesmo se colada com caminho a mais
 * (ex.: "https://xxx.supabase.co/rest/v1/" copiado da tela Data API).
 */
const cleanUrl = (u: string | undefined) =>
  u?.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '').replace(/\/(rest|auth|storage)\/v1.*$/i, '').replace(/\/+$/, '') || undefined;

const url = cleanUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim().replace(/^["']|["']$/g, '') || undefined;

export const supabaseConfigured = Boolean(url && key);
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

export interface AppUser { id: string; name: string; email: string; avatar?: string; demo?: boolean }

export const toAppUser = (u: User): AppUser => ({
  id: u.id,
  name: (u.user_metadata?.full_name as string) || (u.user_metadata?.name as string) || u.email || 'Usuário',
  email: u.email || '',
  avatar: (u.user_metadata?.avatar_url as string) || (u.user_metadata?.picture as string) || undefined,
});

export interface Backend {
  loadAll(): Promise<{ data: Data; settings: Partial<Settings> | null }>;
  insert(table: Table, rows: object[]): Promise<void>;
  update(table: Table, ids: string[], patch: object): Promise<void>;
  remove(table: Table, ids: string[]): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  upload(file: File): Promise<{ path: string; url?: string }>;
  fileUrl(path: string): Promise<string | null>;
  removeFile(path: string): Promise<void>;
}

const emptyData = (): Data => ({
  accounts: [], cards: [], categories: [], tags: [], recurrences: [], transactions: [], budgets: [], goals: [], goal_entries: [],
});

/** Postgres devolve numeric como string: converte campos numéricos. */
const NUMERIC = ['initial_balance', 'credit_limit', 'amount', 'original_amount', 'exchange_rate', 'target'];
const normalize = (row: Record<string, unknown>) => {
  for (const k of NUMERIC) if (row[k] != null) row[k] = Number(row[k]);
  delete row.user_id;
  return row;
};
const chunks = <T,>(arr: T[], n: number) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

export function supabaseBackend(sb: SupabaseClient, userId: string): Backend {
  const check = (error: { message: string } | null) => {
    if (error) throw new Error(error.message);
  };
  return {
    async loadAll() {
      const data = emptyData();
      await Promise.all(
        TABLES.map(async (t) => {
          const rows: Record<string, unknown>[] = [];
          for (let from = 0; ; from += 1000) {
            const { data: page, error } = await sb.from(t).select('*').order('created_at').range(from, from + 999);
            check(error);
            rows.push(...(page || []));
            if (!page || page.length < 1000) break;
          }
          (data[t] as unknown[]) = rows.map(normalize);
        }),
      );
      const { data: s, error } = await sb.from('settings').select('data').eq('user_id', userId).maybeSingle();
      check(error);
      return { data, settings: (s?.data as Partial<Settings>) ?? null };
    },
    async insert(table, rows) {
      for (const c of chunks(rows, 500)) check((await sb.from(table).insert(c)).error);
    },
    async update(table, ids, patch) {
      for (const c of chunks(ids, 200)) check((await sb.from(table).update(patch).in('id', c)).error);
    },
    async remove(table, ids) {
      for (const c of chunks(ids, 200)) check((await sb.from(table).delete().in('id', c)).error);
    },
    async saveSettings(s) {
      check((await sb.from('settings').upsert({ user_id: userId, data: s, updated_at: new Date().toISOString() })).error);
    },
    async upload(file) {
      const safe = file.name.replace(/[^\w.-]+/g, '_');
      const path = `${userId}/${Date.now()}_${safe}`;
      check((await sb.storage.from('attachments').upload(path, file)).error);
      return { path };
    },
    async fileUrl(path) {
      const { data } = await sb.storage.from('attachments').createSignedUrl(path, 3600);
      return data?.signedUrl ?? null;
    },
    async removeFile(path) {
      await sb.storage.from('attachments').remove([path]);
    },
  };
}

/** Modo demonstração: tudo no localStorage deste navegador. */
export function localBackend(): Backend {
  const KEY = 'financas-demo-data';
  const SKEY = 'financas-demo-settings';
  const read = (): Data => ({ ...emptyData(), ...JSON.parse(localStorage.getItem(KEY) || '{}') });
  const write = (d: Data) => localStorage.setItem(KEY, JSON.stringify(d));
  return {
    async loadAll() {
      const s = localStorage.getItem(SKEY);
      return { data: read(), settings: s ? JSON.parse(s) : null };
    },
    async insert(table, rows) {
      const d = read();
      (d[table] as object[]).push(...rows);
      write(d);
    },
    async update(table, ids, patch) {
      const d = read();
      const set = new Set(ids);
      (d[table] as { id: string }[]) = (d[table] as { id: string }[]).map((r) => (set.has(r.id) ? { ...r, ...patch } : r));
      write(d);
    },
    async remove(table, ids) {
      const d = read();
      const set = new Set(ids);
      (d[table] as { id: string }[]) = (d[table] as { id: string }[]).filter((r) => !set.has(r.id));
      write(d);
    },
    async saveSettings(s) {
      localStorage.setItem(SKEY, JSON.stringify(s));
    },
    async upload(file) {
      if (file.size > 400_000) throw new Error('No modo demonstração, anexos podem ter no máximo 400 KB.');
      const url = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result as string);
        r.onerror = () => rej(r.error);
        r.readAsDataURL(file);
      });
      return { path: url, url };
    },
    async fileUrl(path) {
      return path;
    },
    async removeFile() {},
  };
}
