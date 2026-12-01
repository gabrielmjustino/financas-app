import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare, Download, Filter, Paperclip, Repeat, Search, Square, X } from 'lucide-react';
import { useStore } from '../store';
import { CategorySelect, Empty, Field, IconBubble, Modal, Money, Segmented } from '../components/ui';
import { cardInvoice, invoiceMonthDueIn, isOverdue, txLabel } from '../lib/finance';
import { download, exportCSV } from '../lib/io';
import type { Transaction } from '../lib/types';
import { cls, daysInMonth, fmtDate, fmtDayHeader, parseISO, sum } from '../lib/utils';

interface Filters {
  q: string; type: '' | 'income' | 'expense' | 'transfer' | 'card'; status: '' | 'paid' | 'pending';
  accountId: string; cardId: string; categoryId: string | null; tagId: string; showIgnored: boolean;
}
const EMPTY_F: Filters = { q: '', type: '', status: '', accountId: '', cardId: '', categoryId: null, tagId: '', showIgnored: true };

export default function Transactions() {
  const { data, month, openTx, patch, remove, toast, money } = useStore();
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [f, setF] = useState<Filters>(EMPTY_F);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkEdit, setBulkEdit] = useState(false);
  const [day, setDay] = useState<string | null>(null);

  const catChildren = (id: string) => [id, ...data.categories.filter((c) => c.parent_id === id).map((c) => c.id)];

  const txs = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const cats = f.categoryId ? new Set(catChildren(f.categoryId)) : null;
    return data.transactions
      .filter((t) => t.date.startsWith(month))
      .filter((t) => {
        if (q && !(`${t.description} ${t.notes ?? ''}`.toLowerCase().includes(q) || String(t.amount).includes(q))) return false;
        if (f.type === 'card' && !t.card_id) return false;
        if (f.type && f.type !== 'card' && (t.type !== f.type || (f.type === 'expense' && t.card_id))) return false;
        if (f.status === 'paid' && !t.paid) return false;
        if (f.status === 'pending' && t.paid) return false;
        if (f.accountId && t.account_id !== f.accountId && t.to_account_id !== f.accountId) return false;
        if (f.cardId && t.card_id !== f.cardId) return false;
        if (cats && !cats.has(t.category_id ?? '')) return false;
        if (f.tagId && !t.tag_ids.includes(f.tagId)) return false;
        if (!f.showIgnored && t.ignored) return false;
        if (day && t.date !== day) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  }, [data.transactions, data.categories, month, f, day]);

  const counted = txs.filter((t) => !t.ignored);
  const income = sum(counted.filter((t) => t.type === 'income' && !t.card_id).map((t) => t.amount));
  const expense = sum(counted.filter((t) => t.type === 'expense').map((t) => t.amount));
  const activeFilters = Object.entries(f).filter(([k, v]) => k !== 'showIgnored' && v).length + (f.showIgnored ? 0 : 1);

  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of txs) m.set(t.date, [...(m.get(t.date) || []), t]);
    return [...m.entries()];
  }, [txs]);

  const invoicesDue = data.cards.filter((c) => !c.archived).map((c) => cardInvoice(data, c, invoiceMonthDueIn(c, month))).filter((i) => i.total > 0);

  const toggleSel = (id: string) => {
    const s = new Set(selected);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelected(s);
  };
  const ids = [...selected];

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 md:gap-4 mb-4">
        <div className="card p-3 md:p-4"><p className="text-xs text-slate-500">Receitas</p><Money value={income} className="font-bold md:text-lg pos" /></div>
        <div className="card p-3 md:p-4"><p className="text-xs text-slate-500">Despesas</p><Money value={expense} className="font-bold md:text-lg neg" /></div>
        <div className="card p-3 md:p-4"><p className="text-xs text-slate-500">Balanço</p><Money value={income - expense} className="font-bold md:text-lg" colored /></div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-48">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input !pl-9" placeholder="Buscar lançamentos" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        </div>
        <button className={cls('btn btn-outline', activeFilters > 0 && '!border-brand-500 !text-brand-600')} onClick={() => setShowFilters(true)}>
          <Filter size={16} /> Filtros{activeFilters > 0 && ` (${activeFilters})`}
        </button>
        <Segmented value={view} onChange={(v) => { setView(v); setDay(null); }} options={[{ value: 'list', label: 'Lista' }, { value: 'calendar', label: 'Calendário' }]} />
        <button className="icon-btn" title="Exportar CSV" onClick={() => download(`lancamentos-${month}.csv`, exportCSV(data, txs), 'text/csv')}><Download size={18} /></button>
      </div>

      {activeFilters > 0 && <button className="text-xs text-brand-600 font-semibold mb-3 cursor-pointer" onClick={() => setF(EMPTY_F)}>Limpar filtros</button>}

      {view === 'calendar' && <Calendar month={month} txs={txs} day={day} setDay={setDay} />}
      {day && <div className="flex items-center gap-2 mb-2 text-sm"><span>Mostrando {fmtDate(day)}</span><button className="icon-btn" onClick={() => setDay(null)}><X size={14} /></button></div>}

      {invoicesDue.length > 0 && !day && (
        <div className="card mb-3 divide-y divide-slate-100">
          {invoicesDue.map((inv) => (
            <Link key={inv.card.id} to={`/cartoes/${inv.card.id}?fatura=${inv.month}`} className="flex items-center gap-3 px-4 py-3">
              <IconBubble icon="💳" color={inv.card.color} size={36} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Fatura {inv.card.name}</p>
                <p className="text-xs text-slate-400">Vence {fmtDate(inv.due)} · {inv.remaining > 0 ? 'em aberto' : 'paga'}</p>
              </div>
              <Money value={-inv.total} className="text-sm font-semibold" colored />
            </Link>
          ))}
        </div>
      )}

      {selected.size > 0 && (
        <div className="sticky top-16 z-20 card p-2 mb-3 flex flex-wrap items-center gap-2 bg-brand-50 border-brand-100">
          <span className="text-sm font-semibold px-2">{selected.size} selecionado(s)</span>
          <button className="btn btn-outline btn-sm" onClick={() => { patch('transactions', ids, { paid: true }); setSelected(new Set()); toast('Marcados como pagos'); }}>Marcar pago</button>
          <button className="btn btn-outline btn-sm" onClick={() => { patch('transactions', ids, { paid: false }); setSelected(new Set()); }}>Marcar não pago</button>
          <button className="btn btn-outline btn-sm" onClick={() => setBulkEdit(true)}>Editar</button>
          <button className="btn btn-danger btn-sm" onClick={() => { if (confirm(`Excluir ${selected.size} lançamento(s)?`)) { remove('transactions', ids); setSelected(new Set()); toast('Lançamentos excluídos'); } }}>Excluir</button>
          <button className="btn btn-ghost btn-sm ml-auto" onClick={() => setSelected(selected.size === txs.length ? new Set() : new Set(txs.map((t) => t.id)))}>{selected.size === txs.length ? 'Limpar' : 'Selecionar todos'}</button>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="card"><Empty icon="🧾" title="Nenhum lançamento" text="Toque em + para adicionar." /></div>
      ) : (
        <div className="space-y-3">
          {groups.map(([date, items]) => (
            <div key={date} className="card overflow-hidden">
              <div className="px-4 py-2 text-xs font-semibold text-slate-500 bg-slate-50 flex justify-between">
                <span>{fmtDayHeader(date)}</span>
                <span>{money(sum(items.filter((t) => !t.ignored && t.type !== 'transfer' && !(t.type === 'income' && t.card_id)).map((t) => (t.type === 'income' ? t.amount : -t.amount))))}</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {items.map((t) => <TxRow key={t.id} t={t} selected={selected.has(t.id)} onSelect={() => toggleSel(t.id)} onOpen={() => openTx(t)} />)}
              </ul>
            </div>
          ))}
        </div>
      )}

      {showFilters && <FiltersModal f={f} setF={setF} onClose={() => setShowFilters(false)} />}
      {bulkEdit && <BulkEdit ids={ids} onClose={() => { setBulkEdit(false); setSelected(new Set()); }} />}
    </div>
  );
}

export function TxRow({ t, selected, onSelect, onOpen, hideToggle }: { t: Transaction; selected?: boolean; onSelect?(): void; onOpen(): void; hideToggle?: boolean }) {
  const { data, patch } = useStore();
  const cat = data.categories.find((c) => c.id === t.category_id);
  const acc = data.accounts.find((a) => a.id === t.account_id);
  const to = data.accounts.find((a) => a.id === t.to_account_id);
  const card = data.cards.find((c) => c.id === t.card_id);
  const tags = data.tags.filter((x) => t.tag_ids.includes(x.id));
  const value = t.type === 'income' ? t.amount : t.type === 'transfer' ? t.amount : -t.amount;
  const icon = t.type === 'transfer' ? '⇄' : t.type === 'invoice_payment' ? '💳' : cat?.icon ?? (t.type === 'income' ? '💰' : '💸');
  const color = t.type === 'transfer' || t.type === 'invoice_payment' ? '#1d4ed8' : cat?.color ?? '#64748b';
  const sub = t.type === 'transfer' ? `${acc?.name ?? '?'} → ${to?.name ?? '?'}` : card ? `💳 ${card.name}` : acc?.name ?? '';
  const overdue = isOverdue(t);
  return (
    <li className={cls('flex items-center gap-3 px-3 md:px-4 py-3 hover:bg-slate-50', t.ignored && 'opacity-50', selected && 'bg-brand-50')}>
      {onSelect && (
        <button className="text-slate-400 cursor-pointer hidden md:block" onClick={onSelect} aria-label="Selecionar">
          {selected ? <CheckSquare size={18} className="text-brand-600" /> : <Square size={18} />}
        </button>
      )}
      <button onClick={onSelect ?? onOpen} className="shrink-0 cursor-pointer" aria-label="Selecionar">
        {selected ? <span className="w-[38px] h-[38px] rounded-full bg-brand-600 text-white grid place-items-center font-bold">✓</span> : <IconBubble icon={icon} color={color} size={38} />}
      </button>
      <button className="flex-1 min-w-0 text-left cursor-pointer" onClick={onOpen}>
        <p className="text-sm font-medium truncate flex items-center gap-1">
          {txLabel(t)}
          {t.recurrence_id && <Repeat size={12} className="text-slate-400 shrink-0" />}
          {t.attachments.length > 0 && <Paperclip size={12} className="text-slate-400 shrink-0" />}
        </p>
        <p className="text-xs text-slate-400 truncate">
          {cat ? `${cat.name} · ` : ''}{sub}
          {t.ignored && ' · ignorada'}
          {tags.map((x) => <span key={x.id} style={{ color: x.color }}> #{x.name}</span>)}
        </p>
      </button>
      <div className="text-right shrink-0">
        <Money value={value} currency={acc?.currency} className={cls('text-sm font-semibold block', t.type === 'transfer' && 'text-slate-600')} colored={t.type !== 'transfer'} />
        {t.currency && t.original_amount != null && <span className="text-[11px] text-slate-400">{t.original_amount} {t.currency}</span>}
      </div>
      {!hideToggle && !t.card_id && (
        <button
          title={t.paid ? 'Pago/recebido' : 'Pendente'}
          onClick={() => patch('transactions', t.id, { paid: !t.paid })}
          className={cls('w-6 h-6 rounded-full border-2 grid place-items-center shrink-0 cursor-pointer text-[11px] font-bold', t.paid ? 'bg-green-500 border-green-500 text-white' : overdue ? 'border-red-400' : 'border-slate-300')}
        >
          {t.paid ? '✓' : ''}
        </button>
      )}
      {!hideToggle && t.card_id && <span className="w-6 shrink-0" />}
    </li>
  );
}

function Calendar({ month, txs, day, setDay }: { month: string; txs: Transaction[]; day: string | null; setDay(d: string | null): void }) {
  const first = parseISO(`${month}-01`).getDay();
  const n = daysInMonth(month);
  const cells = [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const byDay = new Map<string, { inc: number; exp: number }>();
  for (const t of txs) {
    if (t.ignored || t.type === 'transfer') continue;
    const e = byDay.get(t.date) || { inc: 0, exp: 0 };
    if (t.type === 'income' && !t.card_id) e.inc += t.amount; else if (t.type === 'expense' || t.type === 'invoice_payment') e.exp += t.amount;
    byDay.set(t.date, e);
  }
  const fmt = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace('.', ',')}k` : v.toFixed(0));
  return (
    <div className="card p-3 mb-4">
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400 mb-1">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const e = byDay.get(d);
          return (
            <button key={d} onClick={() => setDay(day === d ? null : d)} className={cls('rounded-lg min-h-14 p-1 text-left cursor-pointer border', day === d ? 'border-brand-500 bg-brand-50' : 'border-transparent hover:bg-slate-50')}>
              <span className="text-xs font-semibold">{Number(d.slice(8))}</span>
              {e?.inc ? <span className="block text-[10px] pos leading-tight">+{fmt(e.inc)}</span> : null}
              {e?.exp ? <span className="block text-[10px] neg leading-tight">-{fmt(e.exp)}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FiltersModal({ f, setF, onClose }: { f: Filters; setF(f: Filters): void; onClose(): void }) {
  const { data } = useStore();
  const [l, setL] = useState(f);
  return (
    <Modal title="Filtros" onClose={onClose} footer={<><button className="btn btn-ghost" onClick={() => setL(EMPTY_F)}>Limpar</button><button className="btn btn-primary" onClick={() => { setF(l); onClose(); }}>Aplicar</button></>}>
      <div className="space-y-3">
        <Field label="Tipo">
          <select className="input" value={l.type} onChange={(e) => setL({ ...l, type: e.target.value as Filters['type'] })}>
            <option value="">Todos</option><option value="income">Receitas</option><option value="expense">Despesas (conta)</option>
            <option value="card">Despesas de cartão</option><option value="transfer">Transferências</option>
          </select>
        </Field>
        <Field label="Situação">
          <select className="input" value={l.status} onChange={(e) => setL({ ...l, status: e.target.value as Filters['status'] })}>
            <option value="">Todas</option><option value="paid">Pagas/recebidas</option><option value="pending">Pendentes</option>
          </select>
        </Field>
        <Field label="Conta">
          <select className="input" value={l.accountId} onChange={(e) => setL({ ...l, accountId: e.target.value })}>
            <option value="">Todas</option>{data.accounts.map((a) => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
          </select>
        </Field>
        <Field label="Cartão">
          <select className="input" value={l.cardId} onChange={(e) => setL({ ...l, cardId: e.target.value })}>
            <option value="">Todos</option>{data.cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Categoria">
          <select className="input" value={l.categoryId ?? ''} onChange={(e) => setL({ ...l, categoryId: e.target.value || null })}>
            <option value="">Todas</option>
            {data.categories.filter((c) => !c.parent_id).map((c) => <option key={c.id} value={c.id}>{c.kind === 'income' ? '↑' : '↓'} {c.icon} {c.name}</option>)}
          </select>
        </Field>
        <Field label="Tag">
          <select className="input" value={l.tagId} onChange={(e) => setL({ ...l, tagId: e.target.value })}>
            <option value="">Todas</option>{data.tags.map((t) => <option key={t.id} value={t.id}>#{t.name}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={l.showIgnored} onChange={(e) => setL({ ...l, showIgnored: e.target.checked })} /> Mostrar transações ignoradas</label>
      </div>
    </Modal>
  );
}

function BulkEdit({ ids, onClose }: { ids: string[]; onClose(): void }) {
  const { data, patch, toast } = useStore();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [accountId, setAccountId] = useState('');
  const [tagId, setTagId] = useState('');
  const [date, setDate] = useState('');
  async function apply() {
    const sel = data.transactions.filter((t) => ids.includes(t.id));
    if (categoryId) await patch('transactions', sel.filter((t) => t.type === kind).map((t) => t.id), { category_id: categoryId });
    if (accountId) await patch('transactions', sel.filter((t) => !t.card_id && t.type !== 'transfer').map((t) => t.id), { account_id: accountId });
    if (date) await patch('transactions', ids, { date });
    if (tagId) for (const t of sel) if (!t.tag_ids.includes(tagId)) await patch('transactions', t.id, { tag_ids: [...t.tag_ids, tagId] });
    toast('Lançamentos atualizados');
    onClose();
  }
  return (
    <Modal title={`Editar ${ids.length} lançamento(s)`} onClose={onClose} footer={<button className="btn btn-primary" onClick={apply}>Aplicar</button>}>
      <p className="text-xs text-slate-500 mb-3">Deixe em branco o que não quiser alterar.</p>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <select className="input" value={kind} onChange={(e) => { setKind(e.target.value as 'expense'); setCategoryId(null); }}><option value="expense">Despesas</option><option value="income">Receitas</option></select>
          <div className="col-span-2"><CategorySelect kind={kind} value={categoryId} onChange={setCategoryId} /></div>
        </div>
        <Field label="Mover para a conta">
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}><option value="">Não alterar</option>{data.accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </Field>
        <Field label="Adicionar tag">
          <select className="input" value={tagId} onChange={(e) => setTagId(e.target.value)}><option value="">Nenhuma</option>{data.tags.map((t) => <option key={t.id} value={t.id}>#{t.name}</option>)}</select>
        </Field>
        <Field label="Alterar data"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

