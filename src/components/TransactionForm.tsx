import { useEffect, useMemo, useState } from 'react';
import { Paperclip, Star, Trash2, X } from 'lucide-react';
import { useStore } from '../store';
import { CategorySelect, ChoiceDialog, Field, Modal, Toggle } from './ui';
import { blankTx, invoiceMonthFor } from '../lib/finance';
import type { Attachment, Frequency, Recurrence, Transaction } from '../lib/types';
import { CURRENCIES, addDays, addMonths, cls, dayInMonth, dayOf, fmtMoney, monthOf, monthShort, parseMoney, round2, todayISO, uid } from '../lib/utils';

type Kind = 'expense' | 'income' | 'card' | 'transfer' | 'payment';
const KIND_LABEL: Record<Kind, string> = { expense: 'Despesa', income: 'Receita', card: 'Despesa cartão', transfer: 'Transferência', payment: 'Pagamento de fatura' };
const KIND_COLOR: Record<Kind, string> = { expense: '#dc2626', income: '#16a34a', card: '#7c3aed', transfer: '#1d4ed8', payment: '#1d4ed8' };
const FREQ: { value: Frequency; label: string }[] = [
  { value: 'monthly', label: 'Mensal' }, { value: 'weekly', label: 'Semanal' }, { value: 'biweekly', label: 'Quinzenal' },
  { value: 'yearly', label: 'Anual' }, { value: 'daily', label: 'Diária' },
];

export default function TransactionForm() {
  const { data, settings, txModal, closeTx, add, patch, remove, backend, toast, markGenerated } = useStore();
  const init = txModal!.initial;
  const existing = init.id ? data.transactions.find((t) => t.id === init.id) : undefined;
  const editing = Boolean(existing);
  const src: Partial<Transaction> = existing ?? init;

  const initialKind: Kind = src.type === 'invoice_payment' ? 'payment' : src.type === 'transfer' ? 'transfer' : src.card_id || (init as { _card?: boolean })._card ? 'card' : src.type === 'income' ? 'income' : 'expense';
  const isRefund = Boolean(src.card_id) && src.type === 'income';
  const activeAccounts = data.accounts.filter((a) => !a.archived || a.id === src.account_id || a.id === src.to_account_id);
  const activeCards = data.cards.filter((c) => !c.archived || c.id === src.card_id);
  const defAccount = (data.accounts.find((a) => a.favorite && !a.archived) ?? activeAccounts[0])?.id ?? '';
  const defCard = (data.cards.find((c) => c.is_default && !c.archived) ?? activeCards[0])?.id ?? '';
  const travel = !editing && settings.travel?.active ? settings.travel : null;

  const [kind, setKind] = useState<Kind>(initialKind);
  const [amount, setAmount] = useState(src.original_amount ?? src.amount ? String(src.original_amount ?? src.amount).replace('.', ',') : '');
  const [description, setDescription] = useState(src.description ?? '');
  const [date, setDate] = useState(src.date ?? todayISO());
  const [paid, setPaid] = useState(src.paid ?? (src.date ? src.date <= todayISO() : true));
  const [accountId, setAccountId] = useState(src.account_id ?? defAccount);
  const [toAccountId, setToAccountId] = useState(src.to_account_id ?? activeAccounts.find((a) => a.id !== (src.account_id ?? defAccount))?.id ?? '');
  const [cardId, setCardId] = useState(src.card_id ?? defCard);
  const [invoiceMonth, setInvoiceMonth] = useState(src.invoice_month ?? '');
  const [invoiceTouched, setInvoiceTouched] = useState(Boolean(src.invoice_month));
  const [categoryId, setCategoryId] = useState<string | null>(src.category_id ?? null);
  const [tagIds, setTagIds] = useState<string[]>(src.tag_ids ?? (travel?.tagId ? [travel.tagId] : []));
  const [notes, setNotes] = useState(src.notes ?? '');
  const [favorite, setFavorite] = useState(src.favorite ?? false);
  const [ignored, setIgnored] = useState(src.ignored ?? false);
  const [reminder, setReminder] = useState(src.reminder ?? false);
  const [attachments, setAttachments] = useState<Attachment[]>(src.attachments ?? []);
  const [uploading, setUploading] = useState(false);
  const [repeat, setRepeat] = useState<'none' | 'fixed' | 'installments'>('none');
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [installments, setInstallments] = useState(2);
  const [installmentMode, setInstallmentMode] = useState<'total' | 'each'>('total');
  const [foreign, setForeign] = useState(Boolean(src.currency) || Boolean(travel && travel.currency !== settings.currency));
  const [currency, setCurrency] = useState(src.currency ?? travel?.currency ?? 'USD');
  const [rate, setRate] = useState(String(src.exchange_rate ?? travel?.rate ?? settings.rates[src.currency ?? travel?.currency ?? 'USD'] ?? 1).replace('.', ','));
  const [scopeDialog, setScopeDialog] = useState<null | 'save' | 'delete'>(null);
  const [showMore, setShowMore] = useState(Boolean(src.notes || src.attachments?.length || src.ignored || src.reminder));

  const card = data.cards.find((c) => c.id === cardId);
  const catKind = kind === 'income' || isRefund ? 'income' : 'expense';
  const isCard = kind === 'card';
  const raw = parseMoney(amount);
  const finalAmount = round2(foreign ? raw * parseMoney(rate) : raw);

  useEffect(() => {
    if (isCard && card && !invoiceTouched) setInvoiceMonth(invoiceMonthFor(card, date));
  }, [isCard, card, date, invoiceTouched]);

  const invoiceOptions = useMemo(() => {
    const base = card ? invoiceMonthFor(card, date) : monthOf(date);
    const set = new Set([-2, -1, 0, 1, 2, 3].map((i) => addMonths(base, i)));
    if (invoiceMonth) set.add(invoiceMonth);
    return [...set].sort();
  }, [card, date, invoiceMonth]);

  const rowFields = (): Partial<Transaction> => ({
    type: kind === 'income' || (kind === 'card' && isRefund) ? 'income' : kind === 'transfer' ? 'transfer' : kind === 'payment' ? 'invoice_payment' : 'expense',
    description: description.trim() || (kind === 'transfer' ? 'Transferência' : ''),
    amount: finalAmount,
    date,
    paid: isCard ? true : paid,
    account_id: isCard ? null : accountId || null,
    to_account_id: kind === 'transfer' ? toAccountId || null : null,
    card_id: isCard || kind === 'payment' ? cardId || null : null,
    invoice_month: isCard || kind === 'payment' ? invoiceMonth || null : null,
    category_id: kind === 'transfer' || kind === 'payment' ? null : categoryId,
    tag_ids: tagIds,
    notes: notes.trim() || null,
    favorite, ignored, reminder,
    currency: foreign ? currency : null,
    original_amount: foreign ? raw : null,
    exchange_rate: foreign ? parseMoney(rate) : null,
    attachments,
  });

  const validate = () => {
    if (!(finalAmount > 0)) return 'Informe um valor maior que zero.';
    if (isCard && !cardId) return 'Cadastre um cartão de crédito primeiro.';
    if (!isCard && !accountId) return 'Escolha uma conta.';
    if (kind === 'transfer' && (!toAccountId || toAccountId === accountId)) return 'Escolha contas de origem e destino diferentes.';
    if (repeat === 'installments' && (installments < 2 || installments > 420)) return 'Número de parcelas inválido.';
    return null;
  };

  async function createNew() {
    const f = rowFields();
    if (repeat === 'installments') {
      const n = installments;
      const per = installmentMode === 'total' ? round2(finalAmount / n) : finalAmount;
      const first = installmentMode === 'total' ? round2(finalAmount - per * (n - 1)) : finalAmount;
      const group = uid();
      const rows = Array.from({ length: n }, (_, i) => blankTx({
        ...f,
        amount: i === 0 ? first : per,
        original_amount: f.original_amount != null ? round2(f.original_amount / (installmentMode === 'total' ? n : 1)) : null,
        date: dayInMonth(addMonths(monthOf(date), i), dayOf(date)),
        invoice_month: f.invoice_month ? addMonths(f.invoice_month, i) : null,
        paid: isCard ? true : i === 0 ? paid : false,
        installment_group: group, installment_number: i + 1, installment_total: n,
      }));
      await add('transactions', rows);
      toast(`${n} parcelas criadas`);
    } else if (repeat === 'fixed') {
      const rec: Recurrence = {
        id: uid(), type: f.type!, description: f.description!, amount: finalAmount, frequency, start_date: date, end_date: null,
        skipped_dates: [], account_id: f.account_id ?? null, to_account_id: f.to_account_id ?? null, card_id: f.card_id ?? null,
        category_id: f.category_id ?? null, tag_ids: tagIds, notes: f.notes ?? null, active: true,
      };
      // O 1º lançamento é criado aqui (respeitando "pago"); o gerador automático cuida dos próximos.
      markGenerated(rec.id, date);
      await add('recurrences', rec);
      await add('transactions', blankTx({ ...f, recurrence_id: rec.id }));
      toast('Lançamento fixo criado');
    } else {
      await add('transactions', blankTx(f));
      toast('Lançamento salvo');
    }
  }

  async function save(scope: 'one' | 'future' = 'one') {
    const err = validate();
    if (err) return toast(err, 'error');
    if (!existing) {
      await createNew();
      return closeTx();
    }
    const f = rowFields();
    await patch('transactions', existing.id, f);
    if (scope === 'future') {
      const shared: Partial<Transaction> = {
        description: f.description, amount: f.amount, category_id: f.category_id, account_id: f.account_id,
        to_account_id: f.to_account_id, card_id: f.card_id, tag_ids: f.tag_ids, notes: f.notes,
      };
      if (existing.recurrence_id) {
        const { amount: a, description: d, category_id, account_id, to_account_id, card_id, tag_ids, notes: n } = shared;
        await patch('recurrences', existing.recurrence_id, { amount: a, description: d, category_id, account_id, to_account_id, card_id, tag_ids, notes: n });
        const ids = data.transactions.filter((t) => t.recurrence_id === existing.recurrence_id && t.date > existing.date && (!t.paid || Boolean(t.card_id))).map((t) => t.id);
        await patch('transactions', ids, shared);
      } else if (existing.installment_group) {
        const ids = data.transactions.filter((t) => t.installment_group === existing.installment_group && (t.installment_number ?? 0) > (existing.installment_number ?? 0)).map((t) => t.id);
        await patch('transactions', ids, shared);
      }
    }
    toast('Alterações salvas');
    closeTx();
  }

  async function del(scope: 'one' | 'future' | 'all') {
    if (!existing) return;
    if (existing.recurrence_id) {
      const rec = data.recurrences.find((r) => r.id === existing.recurrence_id);
      const sameRec = data.transactions.filter((t) => t.recurrence_id === existing.recurrence_id);
      if (scope === 'one') {
        if (rec) await patch('recurrences', rec.id, { skipped_dates: [...rec.skipped_dates, existing.date] });
        await remove('transactions', existing.id);
      } else if (scope === 'future') {
        if (rec) await patch('recurrences', rec.id, { end_date: addDays(existing.date, -1) });
        await remove('transactions', sameRec.filter((t) => t.date >= existing.date).map((t) => t.id));
      } else {
        await remove('transactions', sameRec.map((t) => t.id));
        if (rec) await remove('recurrences', rec.id);
      }
    } else if (existing.installment_group) {
      const group = data.transactions.filter((t) => t.installment_group === existing.installment_group);
      const ids = scope === 'one' ? [existing.id] : scope === 'future' ? group.filter((t) => (t.installment_number ?? 0) >= (existing.installment_number ?? 0)).map((t) => t.id) : group.map((t) => t.id);
      await remove('transactions', ids);
    } else {
      await remove('transactions', existing.id);
    }
    for (const a of existing.attachments) backend.removeFile(a.path).catch(() => {});
    toast('Lançamento excluído');
    closeTx();
  }

  const onSaveClick = () => {
    if (existing && (existing.recurrence_id || existing.installment_group)) setScopeDialog('save');
    else save('one');
  };
  const onDeleteClick = () => {
    if (!existing) return;
    if (existing.recurrence_id || existing.installment_group) setScopeDialog('delete');
    else if (confirm('Excluir este lançamento?')) del('one');
  };

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      const out: Attachment[] = [];
      for (const file of Array.from(files)) {
        const r = await backend.upload(file);
        out.push({ name: file.name, path: r.path });
      }
      setAttachments((a) => [...a, ...out]);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setUploading(false);
    }
  }
  async function openAttachment(a: Attachment) {
    const url = await backend.fileUrl(a.path);
    if (url) window.open(url, '_blank');
  }

  const kinds: Kind[] = editing ? [initialKind] : ['expense', 'income', 'card', 'transfer'];
  const color = KIND_COLOR[kind];

  return (
    <>
      <Modal
        title={isRefund ? (editing ? 'Editar estorno' : 'Estorno no cartão') : editing ? `Editar ${KIND_LABEL[kind].toLowerCase()}` : 'Novo lançamento'}
        onClose={closeTx}
        footer={
          <>
            {editing && <button className="btn btn-danger mr-auto" onClick={onDeleteClick}><Trash2 size={16} /> Excluir</button>}
            <button className="btn btn-ghost" onClick={closeTx}>Cancelar</button>
            <button className="btn text-white" style={{ background: color }} onClick={onSaveClick}>Salvar</button>
          </>
        }
      >
        {!editing && !isRefund && (
          <div className="grid grid-cols-4 gap-1 bg-slate-100 rounded-xl p-1 mb-4">
            {kinds.map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} className={cls('h-9 rounded-lg text-xs font-semibold cursor-pointer', kind === k ? 'bg-white shadow' : 'text-slate-500')} style={kind === k ? { color: KIND_COLOR[k] } : undefined}>
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <span className="label">{foreign ? `Valor em ${currency}` : 'Valor'}</span>
            <input autoFocus={!editing} inputMode="decimal" className="input !h-14 !text-2xl font-bold" style={{ color }} placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
            {foreign && <p className="text-xs text-slate-500 mt-1">Convertido: <b>{fmtMoney(finalAmount, settings.currency)}</b></p>}
          </div>

          <Field label="Descrição">
            <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind === 'income' ? 'Ex.: Salário' : 'Ex.: Mercado'} list="desc-suggestions" />
            <datalist id="desc-suggestions">
              {[...new Set(data.transactions.slice(-300).map((t) => t.description).filter(Boolean))].slice(0, 50).map((d) => <option key={d} value={d} />)}
            </datalist>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Data">
              <input type="date" className="input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </Field>
            {isCard ? (
              <Field label="Fatura">
                <select className="input" value={invoiceMonth} onChange={(e) => { setInvoiceMonth(e.target.value); setInvoiceTouched(true); }}>
                  {invoiceOptions.map((m) => <option key={m} value={m}>{monthShort(m)}</option>)}
                </select>
              </Field>
            ) : kind !== 'payment' ? (
              <div className="flex items-end">
                <Toggle checked={paid} onChange={setPaid} label={kind === 'income' ? (paid ? 'Recebido' : 'Não recebido') : kind === 'transfer' ? (paid ? 'Efetivada' : 'Pendente') : paid ? 'Pago' : 'Não pago'} />
              </div>
            ) : null}
          </div>

          {isCard ? (
            <Field label="Cartão de crédito">
              <select className="input" value={cardId} onChange={(e) => { setCardId(e.target.value); setInvoiceTouched(false); }}>
                {activeCards.length === 0 && <option value="">Nenhum cartão cadastrado</option>}
                {activeCards.map((c) => <option key={c.id} value={c.id}>💳 {c.name}</option>)}
              </select>
            </Field>
          ) : (
            <div className={cls('grid gap-3', kind === 'transfer' && 'grid-cols-2')}>
              <Field label={kind === 'transfer' ? 'De' : kind === 'payment' ? 'Pago com a conta' : 'Conta'}>
                <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
                </select>
              </Field>
              {kind === 'transfer' && (
                <Field label="Para">
                  <select className="input" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                    <option value="">Selecione</option>
                    {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
                  </select>
                </Field>
              )}
            </div>
          )}

          {kind !== 'transfer' && kind !== 'payment' && (
            <Field label="Categoria">
              <CategorySelect kind={catKind} value={categoryId} onChange={setCategoryId} />
            </Field>
          )}

          {data.tags.length > 0 && (
            <div>
              <span className="label">Tags</span>
              <div className="flex flex-wrap gap-2">
                {data.tags.map((t) => {
                  const on = tagIds.includes(t.id);
                  return (
                    <button key={t.id} type="button" className={cls('chip', on && 'text-white')} style={on ? { background: t.color, borderColor: t.color } : undefined} onClick={() => setTagIds(on ? tagIds.filter((x) => x !== t.id) : [...tagIds, t.id])}>
                      #{t.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!editing && kind !== 'payment' && !isRefund && (
            <div className="rounded-xl border border-slate-200 p-3 space-y-3">
              <div className="flex gap-2 flex-wrap">
                {(['none', 'fixed', 'installments'] as const).map((r) => (
                  <button key={r} type="button" className={cls('chip', repeat === r && 'chip-on')} onClick={() => setRepeat(r)}>
                    {r === 'none' ? 'Não repetir' : r === 'fixed' ? (kind === 'income' ? 'Receita fixa' : kind === 'transfer' ? 'Transferência fixa' : 'Despesa fixa') : 'Parcelado'}
                  </button>
                ))}
              </div>
              {repeat === 'fixed' && (
                <Field label="Frequência">
                  <select className="input" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
                    {FREQ.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </Field>
              )}
              {repeat === 'installments' && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Parcelas">
                    <input type="number" min={2} max={420} className="input" value={installments} onChange={(e) => setInstallments(Number(e.target.value))} />
                  </Field>
                  <Field label="O valor informado é">
                    <select className="input" value={installmentMode} onChange={(e) => setInstallmentMode(e.target.value as 'total' | 'each')}>
                      <option value="total">Total da compra</option>
                      <option value="each">Valor de cada parcela</option>
                    </select>
                  </Field>
                  {finalAmount > 0 && installments >= 2 && (
                    <p className="col-span-2 text-xs text-slate-500">
                      {installments}x de <b>{fmtMoney(installmentMode === 'total' ? finalAmount / installments : finalAmount, settings.currency)}</b> = total {fmtMoney(installmentMode === 'total' ? finalAmount : finalAmount * installments, settings.currency)}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {editing && existing?.installment_total && (
            <p className="text-xs text-slate-500">Parcela {existing.installment_number} de {existing.installment_total}</p>
          )}
          {editing && existing?.recurrence_id && <p className="text-xs text-slate-500">Lançamento fixo (repete automaticamente)</p>}

          <button type="button" className="text-sm font-semibold text-brand-600 cursor-pointer" onClick={() => setShowMore(!showMore)}>
            {showMore ? '− Menos opções' : '+ Mais opções (observação, anexos, moeda, lembrete…)'}
          </button>

          {showMore && (
            <div className="space-y-3">
              <Field label="Observação">
                <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>

              <div>
                <span className="label">Anexos</span>
                <div className="flex flex-wrap gap-2">
                  {attachments.map((a) => (
                    <span key={a.path} className="chip">
                      <button type="button" className="underline cursor-pointer max-w-40 truncate" onClick={() => openAttachment(a)}>{a.name}</button>
                      <button type="button" className="cursor-pointer" onClick={() => { setAttachments(attachments.filter((x) => x !== a)); backend.removeFile(a.path).catch(() => {}); }}><X size={12} /></button>
                    </span>
                  ))}
                  <label className="chip">
                    <Paperclip size={12} /> {uploading ? 'Enviando…' : 'Anexar arquivo'}
                    <input type="file" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
                  </label>
                </div>
              </div>

              <Toggle checked={foreign} onChange={setForeign} label="Moeda estrangeira" hint="Converte o valor para a sua moeda principal" />
              {foreign && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Moeda">
                    <select className="input" value={currency} onChange={(e) => { setCurrency(e.target.value); setRate(String(settings.rates[e.target.value] ?? 1).replace('.', ',')); }}>
                      {CURRENCIES.filter((c) => c !== settings.currency).map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Field>
                  <Field label={`Cotação (1 ${currency} em ${settings.currency})`}>
                    <input inputMode="decimal" className="input" value={rate} onChange={(e) => setRate(e.target.value)} />
                  </Field>
                </div>
              )}
              {!isCard && kind !== 'transfer' && kind !== 'payment' && <Toggle checked={reminder} onChange={setReminder} label="Lembrete" hint="Avisa por notificação no dia anterior e no vencimento" />}
              <Toggle checked={ignored} onChange={setIgnored} label="Ignorar transação" hint="Não entra em saldos, faturas nem relatórios" />
              <Toggle checked={favorite} onChange={setFavorite} label={<span className="inline-flex items-center gap-1"><Star size={14} /> Favoritar</span>} hint="Aparece como atalho no botão +" />
            </div>
          )}
        </div>
      </Modal>

      {scopeDialog === 'save' && (
        <ChoiceDialog title="Salvar alterações" text={existing?.recurrence_id ? 'Este é um lançamento fixo.' : 'Este lançamento é parcelado.'} onClose={() => setScopeDialog(null)}
          options={[
            { label: 'Somente este', onClick: () => save('one') },
            { label: existing?.recurrence_id ? 'Este e os próximos' : 'Esta e as próximas parcelas', onClick: () => save('future') },
          ]} />
      )}
      {scopeDialog === 'delete' && (
        <ChoiceDialog title="Excluir lançamento" text={existing?.recurrence_id ? 'Este é um lançamento fixo.' : 'Este lançamento é parcelado.'} onClose={() => setScopeDialog(null)}
          options={[
            { label: 'Somente este', onClick: () => del('one'), danger: true },
            { label: existing?.recurrence_id ? 'Este e os próximos' : 'Esta e as próximas parcelas', onClick: () => del('future'), danger: true },
            { label: existing?.recurrence_id ? 'Todos (inclusive passados)' : 'Todas as parcelas', onClick: () => del('all'), danger: true },
          ]} />
      )}
    </>
  );
}
