import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, FastForward, Pencil, Plus, RotateCcw, Undo2 } from 'lucide-react';
import { useStore } from '../store';
import { Empty, Field, Modal, Money, Progress } from '../components/ui';
import { TxRow } from './Transactions';
import { CardForm } from './Cards';
import { blankTx, cardInvoice, cardUsed, currentInvoiceMonth, STATUS_LABEL, txLabel, type Invoice } from '../lib/finance';
import { addMonths, cls, fmtDate, fmtMoney, monthLabel, parseMoney, round2, todayISO } from '../lib/utils';

const STATUS_COLOR: Record<string, string> = { open: 'bg-blue-100 text-blue-700', closed: 'bg-amber-100 text-amber-700', overdue: 'bg-red-100 text-red-700', paid: 'bg-green-100 text-green-700', future: 'bg-slate-100 text-slate-600', empty: 'bg-slate-100 text-slate-500' };

export default function CardDetail() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, openTx, remove, toast } = useStore();
  const card = data.cards.find((c) => c.id === id);
  const [pay, setPay] = useState(false);
  const [anticipate, setAnticipate] = useState(false);
  const [edit, setEdit] = useState(false);
  if (!card) return <Empty title="Cartão não encontrado" action={<Link className="btn btn-outline" to="/cartoes">Voltar</Link>} />;

  const invMonth = params.get('fatura') || currentInvoiceMonth(card);
  const setInv = (m: string) => setParams({ fatura: m }, { replace: true });
  const inv = cardInvoice(data, card, invMonth);
  const used = cardUsed(data, card);
  const items = [...inv.items].sort((a, b) => b.date.localeCompare(a.date));

  function reopen() {
    if (!confirm('Reabrir a fatura? Os pagamentos registrados para ela serão removidos e o valor volta para a conta.')) return;
    remove('transactions', inv.payments.map((p) => p.id));
    toast('Fatura reaberta');
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Link to="/cartoes" className="icon-btn"><ArrowLeft size={18} /></Link>
        <h1 className="text-xl font-bold flex-1 truncate">💳 {card.name}</h1>
        <button className="icon-btn" onClick={() => setEdit(true)} title="Editar cartão"><Pencil size={16} /></button>
      </div>

      <div className="flex items-center justify-center gap-2 mb-3">
        <button className="icon-btn" onClick={() => setInv(addMonths(invMonth, -1))}><ChevronLeft size={18} /></button>
        <span className="font-semibold min-w-40 text-center">Fatura de {monthLabel(invMonth)}</span>
        <button className="icon-btn" onClick={() => setInv(addMonths(invMonth, 1))}><ChevronRight size={18} /></button>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="card p-5 md:col-span-1 space-y-3 h-fit">
          <span className={cls('inline-block text-xs font-semibold rounded-full px-2.5 py-1', STATUS_COLOR[inv.status])}>{STATUS_LABEL[inv.status]}</span>
          <div>
            <p className="text-xs text-slate-500">Valor da fatura</p>
            <Money value={inv.total} className="text-3xl font-bold" />
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div><p className="text-xs text-slate-500">Fechamento</p><p className="font-medium">{fmtDate(inv.closing)}</p></div>
            <div><p className="text-xs text-slate-500">Vencimento</p><p className="font-medium">{fmtDate(inv.due)}</p></div>
            <div><p className="text-xs text-slate-500">Pago</p><Money value={inv.paid} className="font-medium pos" /></div>
            <div><p className="text-xs text-slate-500">Restante</p><Money value={inv.remaining} className="font-medium" /></div>
          </div>
          {card.credit_limit > 0 && (
            <div>
              <Progress value={used} max={card.credit_limit} color={card.color} />
              <p className="text-xs text-slate-500 mt-1">Limite disponível <Money value={card.credit_limit - used} className="font-semibold" /> de <Money value={card.credit_limit} /></p>
            </div>
          )}
          <div className="flex flex-col gap-2 pt-2">
            {inv.remaining > 0 && <button className="btn btn-primary" onClick={() => setPay(true)}>Pagar fatura</button>}
            {inv.payments.length > 0 && <button className="btn btn-outline" onClick={reopen}><RotateCcw size={16} /> Reabrir fatura</button>}
            <button className="btn btn-outline" onClick={() => openTx({ card_id: card.id, invoice_month: invMonth, type: 'expense' })}><Plus size={16} /> Despesa no cartão</button>
            <button className="btn btn-outline" onClick={() => openTx({ card_id: card.id, invoice_month: invMonth, type: 'income', description: 'Estorno' })}><Undo2 size={16} /> Lançar estorno</button>
            <button className="btn btn-outline" onClick={() => setAnticipate(true)}><FastForward size={16} /> Antecipar parcelas</button>
          </div>
        </div>

        <div className="md:col-span-2 space-y-3">
          {inv.payments.length > 0 && (
            <div className="card">
              <p className="px-4 pt-3 text-xs font-semibold text-slate-500">Pagamentos</p>
              <ul className="divide-y divide-slate-100">
                {inv.payments.map((p) => <TxRow key={p.id} t={p} onOpen={() => openTx(p)} hideToggle />)}
              </ul>
            </div>
          )}
          <div className="card">
            <p className="px-4 pt-3 text-xs font-semibold text-slate-500">Lançamentos ({items.length})</p>
            {items.length === 0 ? <Empty title="Nenhum lançamento nesta fatura" /> : (
              <ul className="divide-y divide-slate-100">{items.map((t) => <TxRow key={t.id} t={t} onOpen={() => openTx(t)} hideToggle />)}</ul>
            )}
          </div>
        </div>
      </div>

      {pay && <PayInvoice inv={inv} onClose={() => setPay(false)} />}
      {anticipate && <Anticipate inv={inv} onClose={() => setAnticipate(false)} />}
      {edit && <CardForm initial={card} onClose={() => setEdit(false)} />}
    </div>
  );
}

function PayInvoice({ inv, onClose }: { inv: Invoice; onClose(): void }) {
  const { data, add, toast, settings } = useStore();
  const [mode, setMode] = useState<'total' | 'partial'>('total');
  const [value, setValue] = useState(String(inv.remaining).replace('.', ','));
  const [accountId, setAccountId] = useState(inv.card.account_id ?? data.accounts.find((a) => a.favorite)?.id ?? data.accounts[0]?.id ?? '');
  const [date, setDate] = useState(todayISO());
  const [carry, setCarry] = useState(true);
  const amount = mode === 'total' ? inv.remaining : round2(parseMoney(value));
  const rest = round2(inv.remaining - amount);
  async function save() {
    if (!accountId) return toast('Escolha a conta', 'error');
    if (!(amount > 0)) return toast('Valor inválido', 'error');
    await add('transactions', blankTx({ type: 'invoice_payment', description: `Pagamento fatura ${inv.card.name}`, amount, date, paid: true, account_id: accountId, card_id: inv.card.id, invoice_month: inv.month }));
    if (mode === 'partial' && rest > 0 && carry) {
      // Saldo restante vai para a próxima fatura: lança como crédito nesta e débito na próxima.
      await add('transactions', [
        blankTx({ type: 'income', description: 'Saldo transferido para a próxima fatura', amount: rest, date: inv.closing, card_id: inv.card.id, invoice_month: inv.month }),
        blankTx({ type: 'expense', description: `Saldo restante da fatura anterior`, amount: rest, date: inv.closing, card_id: inv.card.id, invoice_month: addMonths(inv.month, 1) }),
      ]);
    }
    toast(inv.status === 'open' ? 'Pagamento adiantado registrado' : 'Fatura paga');
    onClose();
  }
  return (
    <Modal title={`Pagar fatura · ${inv.card.name}`} onClose={onClose} footer={<button className="btn btn-primary" onClick={save}>Confirmar pagamento</button>}>
      <div className="space-y-3">
        <p className="text-sm text-slate-500">Restante: <b>{fmtMoney(inv.remaining, settings.currency)}</b>{inv.status === 'open' && ' (fatura ainda aberta: pagamento adiantado)'}</p>
        <div className="flex gap-2">
          <button className={cls('chip', mode === 'total' && 'chip-on')} onClick={() => setMode('total')}>Pagamento total</button>
          <button className={cls('chip', mode === 'partial' && 'chip-on')} onClick={() => setMode('partial')}>Pagamento parcial</button>
        </div>
        {mode === 'partial' && (
          <>
            <Field label="Valor pago"><input inputMode="decimal" className="input" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
            {rest > 0 && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={carry} onChange={(e) => setCarry(e.target.checked)} /> Levar o restante ({fmtMoney(rest, settings.currency)}) para a próxima fatura</label>}
          </>
        )}
        <Field label="Pagar com a conta">
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{data.accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}</select>
        </Field>
        <Field label="Data do pagamento"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function Anticipate({ inv, onClose }: { inv: Invoice; onClose(): void }) {
  const { data, patch, toast, settings } = useStore();
  const future = data.transactions
    .filter((t) => t.card_id === inv.card.id && t.installment_group && t.invoice_month && t.invoice_month > inv.month && t.type === 'expense')
    .sort((a, b) => (a.invoice_month! + a.installment_number).localeCompare(b.invoice_month! + b.installment_number));
  const [sel, setSel] = useState<Set<string>>(new Set());
  const total = round2(future.filter((t) => sel.has(t.id)).reduce((a, t) => a + t.amount, 0));
  async function save() {
    if (!sel.size) return onClose();
    await patch('transactions', [...sel], { invoice_month: inv.month });
    toast(`${sel.size} parcela(s) antecipada(s) para esta fatura`);
    onClose();
  }
  return (
    <Modal title="Antecipar parcelas" onClose={onClose} footer={<button className="btn btn-primary" onClick={save}>Antecipar {sel.size > 0 && `(${fmtMoney(total, settings.currency)})`}</button>}>
      <p className="text-sm text-slate-500 mb-3">As parcelas selecionadas serão movidas para a fatura de {monthLabel(inv.month)}.</p>
      {future.length === 0 ? <Empty title="Não há parcelas futuras neste cartão" /> : (
        <ul className="divide-y divide-slate-100">
          {future.map((t) => (
            <li key={t.id}>
              <label className="flex items-center gap-3 py-2 text-sm cursor-pointer">
                <input type="checkbox" checked={sel.has(t.id)} onChange={() => { const s = new Set(sel); s.has(t.id) ? s.delete(t.id) : s.add(t.id); setSel(s); }} />
                <span className="flex-1">{txLabel(t)} <span className="text-xs text-slate-400">· fatura {t.invoice_month}</span></span>
                <Money value={t.amount} />
              </label>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
