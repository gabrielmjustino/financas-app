import { useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Plus, Scale, Star, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import { ColorPicker, EmojiPicker, Empty, Field, IconBubble, Modal, Money, PageHeader, Toggle } from '../components/ui';
import { accountBalance, blankTx, toMain } from '../lib/finance';
import type { Account } from '../lib/types';
import { CURRENCIES, endOfMonth, monthLabel, parseMoney, round2, sum, todayISO, uid } from '../lib/utils';

export const ACCOUNT_KINDS: Record<string, string> = { checking: 'Conta corrente', savings: 'Poupança', wallet: 'Carteira', investment: 'Investimento', other: 'Outros' };

export default function Accounts() {
  const { data, settings, month, patch, remove, toast } = useStore();
  const [edit, setEdit] = useState<Partial<Account> | null>(null);
  const [adjust, setAdjust] = useState<Account | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const active = data.accounts.filter((a) => !a.archived);
  const archived = data.accounts.filter((a) => a.archived);
  const end = endOfMonth(month);
  const totalNow = sum(active.filter((a) => a.include_in_total).map((a) => toMain(accountBalance(data, a), a.currency, settings)));
  const totalEnd = sum(active.filter((a) => a.include_in_total).map((a) => toMain(accountBalance(data, a, { until: end, projected: true }), a.currency, settings)));

  function del(a: Account) {
    const n = data.transactions.filter((t) => t.account_id === a.id || t.to_account_id === a.id).length;
    if (!confirm(n ? `A conta "${a.name}" tem ${n} lançamento(s), que também serão excluídos. Prefere arquivar? Clique OK para EXCLUIR mesmo assim.` : `Excluir a conta "${a.name}"?`)) return;
    remove('transactions', data.transactions.filter((t) => t.account_id === a.id || t.to_account_id === a.id).map((t) => t.id));
    remove('recurrences', data.recurrences.filter((r) => r.account_id === a.id || r.to_account_id === a.id).map((r) => r.id));
    remove('accounts', a.id);
    toast('Conta excluída');
  }

  const Row = ({ a }: { a: Account }) => {
    const now = accountBalance(data, a);
    const proj = accountBalance(data, a, { until: end, projected: true });
    return (
      <li className="flex items-center gap-3 px-4 py-3">
        <IconBubble icon={a.icon} color={a.color} />
        <div className="flex-1 min-w-0">
          <p className="font-medium truncate flex items-center gap-1">{a.name} {a.favorite && <Star size={13} className="fill-amber-400 text-amber-400" />}</p>
          <p className="text-xs text-slate-400">{ACCOUNT_KINDS[a.kind] ?? a.kind}{a.currency !== settings.currency && ` · ${a.currency}`}{!a.include_in_total && ' · fora do saldo geral'}</p>
        </div>
        <div className="text-right">
          <Money value={now} currency={a.currency} className="font-semibold block" colored />
          <span className="text-[11px] text-slate-400">previsto <Money value={proj} currency={a.currency} /></span>
        </div>
        <div className="flex">
          {!a.archived && <button className="icon-btn" title="Ajustar saldo" onClick={() => setAdjust(a)}><Scale size={16} /></button>}
          <button className="icon-btn" title="Editar" onClick={() => setEdit(a)}><Pencil size={16} /></button>
          <button className="icon-btn" title={a.archived ? 'Desarquivar' : 'Arquivar'} onClick={() => { patch('accounts', a.id, { archived: !a.archived }); toast(a.archived ? 'Conta desarquivada' : 'Conta arquivada'); }}>
            {a.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
          </button>
          {a.archived && <button className="icon-btn text-red-500" title="Excluir" onClick={() => del(a)}><Trash2 size={16} /></button>}
        </div>
      </li>
    );
  };

  return (
    <div>
      <PageHeader title="Contas">
        <button className="btn btn-primary" onClick={() => setEdit({})}><Plus size={16} /> Nova conta</button>
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="card p-4"><p className="text-xs text-slate-500">Saldo atual</p><Money value={totalNow} className="text-xl font-bold" colored /></div>
        <div className="card p-4"><p className="text-xs text-slate-500">Previsto ({monthLabel(month)})</p><Money value={totalEnd} className="text-xl font-bold" colored /></div>
      </div>
      <div className="card">
        {active.length === 0 ? <Empty title="Nenhuma conta ativa" /> : <ul className="divide-y divide-slate-100">{active.map((a) => <Row key={a.id} a={a} />)}</ul>}
      </div>
      {archived.length > 0 && (
        <div className="mt-4">
          <button className="text-sm font-semibold text-slate-500 cursor-pointer" onClick={() => setShowArchived(!showArchived)}>{showArchived ? '▾' : '▸'} Contas arquivadas ({archived.length})</button>
          {showArchived && <div className="card mt-2"><ul className="divide-y divide-slate-100">{archived.map((a) => <Row key={a.id} a={a} />)}</ul></div>}
        </div>
      )}
      {edit && <AccountForm initial={edit} onClose={() => setEdit(null)} onDelete={edit.id ? () => { del(edit as Account); setEdit(null); } : undefined} />}
      {adjust && <AdjustBalance account={adjust} onClose={() => setAdjust(null)} />}
    </div>
  );
}

function AccountForm({ initial, onClose, onDelete }: { initial: Partial<Account>; onClose(): void; onDelete?(): void }) {
  const { add, patch, data, settings, toast } = useStore();
  const [a, setA] = useState<Account>({
    id: initial.id ?? uid(), name: '', kind: 'checking', initial_balance: 0, currency: settings.currency, color: '#1d4ed8', icon: '🏦',
    include_in_total: true, favorite: false, archived: false, ...initial,
  });
  const [bal, setBal] = useState(String(a.initial_balance).replace('.', ','));
  async function save() {
    if (!a.name.trim()) return toast('Dê um nome à conta', 'error');
    const row = { ...a, name: a.name.trim(), initial_balance: parseMoney(bal) };
    if (row.favorite) {
      const others = data.accounts.filter((x) => x.favorite && x.id !== row.id).map((x) => x.id);
      if (others.length) await patch('accounts', others, { favorite: false });
    }
    if (initial.id) await patch('accounts', a.id, row); else await add('accounts', row);
    toast('Conta salva');
    onClose();
  }
  return (
    <Modal title={initial.id ? 'Editar conta' : 'Nova conta'} onClose={onClose}
      footer={<>{onDelete && <button className="btn btn-danger mr-auto" onClick={onDelete}><Trash2 size={16} /> Excluir</button>}<button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={save}>Salvar</button></>}>
      <div className="space-y-3">
        <Field label="Nome"><input className="input" autoFocus value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} placeholder="Ex.: Nubank, Itaú, Carteira" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo">
            <select className="input" value={a.kind} onChange={(e) => setA({ ...a, kind: e.target.value })}>{Object.entries(ACCOUNT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          <Field label="Moeda">
            <select className="input" value={a.currency} onChange={(e) => setA({ ...a, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
        </div>
        <Field label="Saldo inicial"><input inputMode="decimal" className="input" value={bal} onChange={(e) => setBal(e.target.value)} /></Field>
        <div><span className="label">Cor</span><ColorPicker value={a.color} onChange={(color) => setA({ ...a, color })} /></div>
        <div><span className="label">Ícone</span><EmojiPicker value={a.icon} onChange={(icon) => setA({ ...a, icon })} /></div>
        <Toggle checked={a.include_in_total} onChange={(v) => setA({ ...a, include_in_total: v })} label="Somar no saldo geral" hint="Desative para contas como investimentos ou reservas" />
        <Toggle checked={a.favorite} onChange={(v) => setA({ ...a, favorite: v })} label="Conta favorita" hint="Já vem selecionada nos novos lançamentos" />
      </div>
    </Modal>
  );
}

function AdjustBalance({ account, onClose }: { account: Account; onClose(): void }) {
  const { data, add, patch, toast } = useStore();
  const current = accountBalance(data, account);
  const [value, setValue] = useState(String(current).replace('.', ','));
  const [mode, setMode] = useState<'transaction' | 'initial'>('transaction');
  async function save() {
    const target = parseMoney(value);
    const diff = round2(target - current);
    if (diff === 0) return onClose();
    if (mode === 'initial') {
      await patch('accounts', account.id, { initial_balance: round2(account.initial_balance + diff) });
    } else {
      await add('transactions', blankTx({ type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), description: 'Ajuste de saldo', account_id: account.id, date: todayISO(), paid: true }));
    }
    toast('Saldo ajustado');
    onClose();
  }
  return (
    <Modal title={`Ajustar saldo · ${account.name}`} onClose={onClose} footer={<button className="btn btn-primary" onClick={save}>Ajustar</button>}>
      <div className="space-y-3">
        <p className="text-sm text-slate-500">Saldo atual no app: <Money value={current} currency={account.currency} className="font-semibold" /></p>
        <Field label="Saldo real da conta"><input inputMode="decimal" autoFocus className="input" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
        <label className="flex items-start gap-2 text-sm"><input type="radio" checked={mode === 'transaction'} onChange={() => setMode('transaction')} className="mt-1" /> Criar um lançamento de ajuste (aparece nas transações)</label>
        <label className="flex items-start gap-2 text-sm"><input type="radio" checked={mode === 'initial'} onChange={() => setMode('initial')} className="mt-1" /> Alterar o saldo inicial (não gera lançamento)</label>
      </div>
    </Modal>
  );
}
