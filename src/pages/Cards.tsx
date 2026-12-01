import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, ArchiveRestore, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import { ColorPicker, Empty, Field, Modal, Money, PageHeader, Progress, Toggle } from '../components/ui';
import { cardInvoice, cardUsed, currentInvoiceMonth, STATUS_LABEL } from '../lib/finance';
import type { Card } from '../lib/types';
import { fmtDate, parseMoney, uid } from '../lib/utils';

export const BRANDS: Record<string, string> = { visa: 'Visa', mastercard: 'Mastercard', elo: 'Elo', amex: 'American Express', hipercard: 'Hipercard', diners: 'Diners', other: 'Outra' };

export default function Cards() {
  const { data, patch, toast } = useStore();
  const [edit, setEdit] = useState<Partial<Card> | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const active = data.cards.filter((c) => !c.archived);
  const archived = data.cards.filter((c) => c.archived);

  const CardTile = ({ c }: { c: Card }) => {
    const inv = cardInvoice(data, c, currentInvoiceMonth(c));
    const used = cardUsed(data, c);
    return (
      <div className="card overflow-hidden">
        <Link to={`/cartoes/${c.id}`} className="block p-4 text-white" style={{ background: `linear-gradient(135deg, ${c.color}, ${c.color}cc)` }}>
          <div className="flex justify-between items-start">
            <div>
              <p className="font-semibold flex items-center gap-1">{c.name} {c.is_default && <Star size={13} className="fill-white" />}</p>
              <p className="text-xs opacity-80">{BRANDS[c.brand] ?? c.brand} · fecha dia {c.closing_day} · vence dia {c.due_day}</p>
            </div>
            <span className="text-2xl">💳</span>
          </div>
          <p className="text-xs opacity-80 mt-4">Fatura atual ({STATUS_LABEL[inv.status].toLowerCase()})</p>
          <Money value={inv.total} className="text-2xl font-bold" />
          <p className="text-xs opacity-80">Vence em {fmtDate(inv.due)}</p>
        </Link>
        <div className="p-4">
          {c.credit_limit > 0 ? (
            <>
              <Progress value={used} max={c.credit_limit} color={c.color} />
              <div className="flex justify-between text-xs text-slate-500 mt-1">
                <span>Usado <Money value={used} /></span>
                <span>Disponível <Money value={c.credit_limit - used} className="font-semibold text-slate-700" /></span>
              </div>
            </>
          ) : <p className="text-xs text-slate-400">Sem limite informado</p>}
          <div className="flex gap-1 mt-3 justify-end">
            <button className="icon-btn" title="Editar" onClick={() => setEdit(c)}><Pencil size={16} /></button>
            <button className="icon-btn" title={c.archived ? 'Desarquivar' : 'Arquivar'} onClick={() => { patch('cards', c.id, { archived: !c.archived }); toast(c.archived ? 'Cartão desarquivado' : 'Cartão arquivado'); }}>
              {c.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div>
      <PageHeader title="Cartões de crédito">
        <button className="btn btn-primary" onClick={() => setEdit({})}><Plus size={16} /> Novo cartão</button>
      </PageHeader>
      {active.length === 0 ? (
        <div className="card"><Empty icon="💳" title="Nenhum cartão cadastrado" text="Cadastre um cartão para controlar faturas, parcelas e limite." action={<button className="btn btn-primary" onClick={() => setEdit({})}>Adicionar cartão</button>} /></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">{active.map((c) => <CardTile key={c.id} c={c} />)}</div>
      )}
      {archived.length > 0 && (
        <div className="mt-6">
          <button className="text-sm font-semibold text-slate-500 cursor-pointer" onClick={() => setShowArchived(!showArchived)}>{showArchived ? '▾' : '▸'} Cartões arquivados ({archived.length})</button>
          {showArchived && <div className="grid gap-4 md:grid-cols-2 mt-2">{archived.map((c) => <CardTile key={c.id} c={c} />)}</div>}
        </div>
      )}
      {edit && <CardForm initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

export function CardForm({ initial, onClose }: { initial: Partial<Card>; onClose(): void }) {
  const { add, patch, remove, data, toast } = useStore();
  const [c, setC] = useState<Card>({
    id: initial.id ?? uid(), name: '', brand: 'mastercard', credit_limit: 0, closing_day: 1, due_day: 10,
    account_id: data.accounts.find((a) => a.favorite)?.id ?? data.accounts[0]?.id ?? null, color: '#7c3aed',
    is_default: data.cards.length === 0, archived: false, ...initial,
  });
  const [limit, setLimit] = useState(String(c.credit_limit).replace('.', ','));
  async function save() {
    if (!c.name.trim()) return toast('Dê um nome ao cartão', 'error');
    const row = { ...c, name: c.name.trim(), credit_limit: parseMoney(limit), closing_day: Math.min(31, Math.max(1, c.closing_day)), due_day: Math.min(31, Math.max(1, c.due_day)) };
    if (row.is_default) {
      const others = data.cards.filter((x) => x.is_default && x.id !== row.id).map((x) => x.id);
      if (others.length) await patch('cards', others, { is_default: false });
    }
    if (initial.id) await patch('cards', c.id, row); else await add('cards', row);
    toast('Cartão salvo');
    onClose();
  }
  function del() {
    const n = data.transactions.filter((t) => t.card_id === c.id).length;
    if (!confirm(n ? `Este cartão tem ${n} lançamento(s), que também serão excluídos. Excluir mesmo assim? (Você pode arquivar em vez de excluir.)` : 'Excluir este cartão?')) return;
    remove('transactions', data.transactions.filter((t) => t.card_id === c.id).map((t) => t.id));
    remove('recurrences', data.recurrences.filter((r) => r.card_id === c.id).map((r) => r.id));
    remove('cards', c.id);
    toast('Cartão excluído');
    onClose();
  }
  return (
    <Modal title={initial.id ? 'Editar cartão' : 'Novo cartão'} onClose={onClose}
      footer={<>{initial.id && <button className="btn btn-danger mr-auto" onClick={del}><Trash2 size={16} /> Excluir</button>}<button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" onClick={save}>Salvar</button></>}>
      <div className="space-y-3">
        <Field label="Nome"><input className="input" autoFocus value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} placeholder="Ex.: Nubank, Inter" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bandeira"><select className="input" value={c.brand} onChange={(e) => setC({ ...c, brand: e.target.value })}>{Object.entries(BRANDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Limite"><input inputMode="decimal" className="input" value={limit} onChange={(e) => setLimit(e.target.value)} /></Field>
          <Field label="Dia do fechamento"><input type="number" min={1} max={31} className="input" value={c.closing_day} onChange={(e) => setC({ ...c, closing_day: Number(e.target.value) })} /></Field>
          <Field label="Dia do vencimento"><input type="number" min={1} max={31} className="input" value={c.due_day} onChange={(e) => setC({ ...c, due_day: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Conta padrão para pagamento da fatura">
          <select className="input" value={c.account_id ?? ''} onChange={(e) => setC({ ...c, account_id: e.target.value || null })}>
            <option value="">Nenhuma</option>{data.accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
          </select>
        </Field>
        <div><span className="label">Cor</span><ColorPicker value={c.color} onChange={(color) => setC({ ...c, color })} /></div>
        <Toggle checked={c.is_default} onChange={(v) => setC({ ...c, is_default: v })} label="Cartão padrão" hint="Já vem selecionado nas despesas de cartão" />
        <p className="text-xs text-slate-400">Compras feitas no dia do fechamento ou depois entram na fatura seguinte.</p>
      </div>
    </Modal>
  );
}
