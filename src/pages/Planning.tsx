import { useState } from 'react';
import { AlertTriangle, Copy, Pencil, Plus } from 'lucide-react';
import { useStore } from '../store';
import { CategorySelect, Empty, Field, IconBubble, Modal, Money, PageHeader, Progress, Toggle } from '../components/ui';
import { budgetsForMonth, byCategory, monthTotals } from '../lib/finance';
import { addMonths, fmtMoney, monthLabel, parseMoney, round2, sum } from '../lib/utils';

export default function Planning() {
  const { data, month, settings, add, toast } = useStore();
  const [edit, setEdit] = useState<{ categoryId: string | null; amount?: number; id?: string; repeating?: boolean } | null>(null);
  const budgets = budgetsForMonth(data, month);
  const spentRows = byCategory(data, month, 'expense');
  const spentRaw = byCategory(data, month, 'expense', { rollup: false });
  const spentOf = (cid: string | null) => {
    const isSub = Boolean(data.categories.find((c) => c.id === cid)?.parent_id);
    return (isSub ? spentRaw : spentRows).find((r) => r.id === cid)?.value ?? 0;
  };
  const catEntries = [...budgets.entries()].filter(([cid]) => cid !== null) as [string, { amount: number; id: string; repeating: boolean }][];
  const general = budgets.get(null);
  const planned = sum(catEntries.map(([, b]) => b.amount));
  const spentPlanned = sum(catEntries.map(([cid]) => spentOf(cid)));
  const budgetedRoots = new Set(catEntries.map(([cid]) => data.categories.find((c) => c.id === cid)?.parent_id ?? cid));
  const remainingCats = spentRows.filter((r) => r.id === null || !budgetedRoots.has(r.id));
  const spentOther = sum(remainingCats.map((r) => r.value));
  const totals = monthTotals(data, month, settings);
  const over = catEntries.filter(([cid, b]) => spentOf(cid) > b.amount);

  async function copyPrev() {
    const prev = budgetsForMonth(data, addMonths(month, -1));
    const rows = [...prev.entries()].filter(([cid, b]) => !b.repeating && !data.budgets.some((x) => x.month === month && x.category_id === cid)).map(([cid, b]) => ({ category_id: cid, month, amount: b.amount }));
    if (!rows.length) return toast('Nada para copiar do mês anterior (os orçamentos repetidos já valem para todos os meses).', 'error');
    await add('budgets', rows);
    toast('Planejamento copiado');
  }

  return (
    <div>
      <PageHeader title={`Planejamento · ${monthLabel(month)}`}>
        <button className="btn btn-outline" onClick={copyPrev}><Copy size={16} /> Copiar mês anterior</button>
        <button className="btn btn-primary" onClick={() => setEdit({ categoryId: null })}><Plus size={16} /> Adicionar</button>
      </PageHeader>

      <div className="grid md:grid-cols-3 gap-3 mb-4">
        <div className="card p-4">
          <p className="text-xs text-slate-500">Planejado por categoria</p>
          <Money value={planned} className="text-xl font-bold" />
          <div className="mt-2"><Progress value={spentPlanned} max={planned} /></div>
          <p className="text-xs text-slate-500 mt-1">Gasto <Money value={spentPlanned} /> · {planned > 0 ? `${Math.round((spentPlanned / planned) * 100)}%` : '–'}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">Limite geral do mês</p>
          {general ? (
            <>
              <Money value={general.amount} className="text-xl font-bold" />
              <div className="mt-2"><Progress value={totals.expense} max={general.amount} /></div>
              <p className="text-xs text-slate-500 mt-1 flex justify-between">Gasto <Money value={totals.expense} /><button className="text-brand-600 font-semibold cursor-pointer" onClick={() => setEdit({ categoryId: null, amount: general.amount, id: general.id, repeating: general.repeating })}>editar</button></p>
            </>
          ) : <button className="btn btn-outline btn-sm mt-2" onClick={() => setEdit({ categoryId: null })}>Definir limite geral</button>}
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">Receitas previstas no mês</p>
          <Money value={totals.income} className="text-xl font-bold pos" />
          <p className="text-xs text-slate-500 mt-1">Sobra se cumprir o plano: <Money value={round2(totals.income - Math.max(planned + spentOther, general?.amount ?? 0))} colored /></p>
        </div>
      </div>

      {over.length > 0 && (
        <div className="card p-3 mb-4 bg-red-50 border-red-100 text-red-700 text-sm flex gap-2 items-start">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>Limite ultrapassado em: {over.map(([cid]) => data.categories.find((c) => c.id === cid)?.name).join(', ')}.</span>
        </div>
      )}

      <div className="card">
        {catEntries.length === 0 ? (
          <Empty icon="🎯" title="Nenhuma categoria planejada" text="Defina quanto quer gastar em cada categoria neste mês." action={<button className="btn btn-primary" onClick={() => setEdit({ categoryId: null })}>Planejar categoria</button>} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {catEntries.sort((a, b) => spentOf(b[0]) / b[1].amount - spentOf(a[0]) / a[1].amount).map(([cid, b]) => {
              const cat = data.categories.find((c) => c.id === cid);
              const s = spentOf(cid);
              const pct = b.amount > 0 ? Math.round((s / b.amount) * 100) : 0;
              return (
                <li key={cid} className="px-4 py-3">
                  <div className="flex items-center gap-3 mb-2">
                    <IconBubble icon={cat?.icon ?? '🏷️'} color={cat?.color ?? '#64748b'} size={36} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{cat?.name ?? 'Categoria removida'} {b.repeating && <span className="text-[10px] text-slate-400 font-normal">· todo mês</span>}</p>
                      <p className="text-xs text-slate-500"><Money value={s} /> de <Money value={b.amount} /> · {s <= b.amount ? <>resta <Money value={b.amount - s} /></> : <span className="neg">excedeu <Money value={s - b.amount} /></span>}</p>
                    </div>
                    <span className={`text-sm font-bold ${pct >= 100 ? 'neg' : pct >= 80 ? 'text-amber-600' : 'text-slate-600'}`}>{pct}%</span>
                    <button className="icon-btn" onClick={() => setEdit({ categoryId: cid, amount: b.amount, id: b.id, repeating: b.repeating })}><Pencil size={16} /></button>
                  </div>
                  <Progress value={s} max={b.amount} />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {remainingCats.length > 0 && (
        <div className="card mt-4">
          <div className="px-4 pt-3 flex justify-between text-sm"><span className="font-semibold">Categorias restantes</span><Money value={spentOther} className="font-semibold" /></div>
          <p className="px-4 text-xs text-slate-400">Gastos em categorias sem planejamento</p>
          <ul className="divide-y divide-slate-100 mt-2">
            {remainingCats.map((r) => (
              <li key={r.id ?? 'none'} className="flex items-center gap-3 px-4 py-2.5">
                <span className="text-lg">{r.category?.icon ?? '❔'}</span>
                <span className="flex-1 text-sm">{r.category?.name ?? 'Sem categoria'}</span>
                <Money value={r.value} className="text-sm" />
                {r.id && <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ categoryId: r.id })}>Planejar</button>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {edit && <BudgetForm initial={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function BudgetForm({ initial, onClose }: { initial: { categoryId: string | null; amount?: number; id?: string; repeating?: boolean }; onClose(): void }) {
  const { data, month, add, patch, remove, toast, settings } = useStore();
  const [scope, setScope] = useState<'category' | 'general'>(initial.id && initial.categoryId === null ? 'general' : 'category');
  const [categoryId, setCategoryId] = useState<string | null>(initial.categoryId ?? data.categories.find((c) => c.kind === 'expense' && !c.parent_id && !c.archived)?.id ?? null);
  const [amount, setAmount] = useState(initial.amount ? String(initial.amount).replace('.', ',') : '');
  const [repeat, setRepeat] = useState(initial.repeating ?? true);
  // média dos últimos 3 meses como sugestão
  const avg = categoryId ? round2(sum([1, 2, 3].map((i) => byCategory(data, addMonths(month, -i), 'expense').find((r) => r.id === categoryId)?.value ?? 0)) / 3) : 0;

  async function save() {
    const v = parseMoney(amount);
    if (!(v > 0)) return toast('Informe um valor', 'error');
    const cid = scope === 'general' ? null : categoryId;
    if (scope === 'category' && !cid) return toast('Escolha a categoria', 'error');
    const row = { category_id: cid, month: repeat ? null : month, amount: v };
    const existing = initial.id ? data.budgets.find((b) => b.id === initial.id) : undefined;
    if (existing && (existing.month === null) === repeat && existing.category_id === cid) await patch('budgets', existing.id, row);
    else {
      const dup = data.budgets.find((b) => b.category_id === cid && b.month === row.month);
      if (dup) await patch('budgets', dup.id, row); else await add('budgets', row);
    }
    toast('Planejamento salvo');
    onClose();
  }
  async function del() {
    if (initial.id) await remove('budgets', initial.id);
    onClose();
  }
  return (
    <Modal title="Planejar gasto" onClose={onClose} footer={<>{initial.id && <button className="btn btn-danger mr-auto" onClick={del}>Remover</button>}<button className="btn btn-primary" onClick={save}>Salvar</button></>}>
      <div className="space-y-3">
        <div className="flex gap-2">
          <button className={`chip ${scope === 'category' ? 'chip-on' : ''}`} onClick={() => setScope('category')}>Por categoria</button>
          <button className={`chip ${scope === 'general' ? 'chip-on' : ''}`} onClick={() => setScope('general')}>Limite geral do mês</button>
        </div>
        {scope === 'category' && (
          <Field label="Categoria"><CategorySelect kind="expense" value={categoryId} onChange={setCategoryId} allowEmpty={false} /></Field>
        )}
        <Field label="Valor máximo"><input inputMode="decimal" autoFocus className="input" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" /></Field>
        {avg > 0 && <p className="text-xs text-slate-500">Média gasta nos últimos 3 meses: <button className="text-brand-600 font-semibold cursor-pointer" onClick={() => setAmount(String(avg).replace('.', ','))}>{fmtMoney(avg, settings.currency)}</button></p>}
        <Toggle checked={repeat} onChange={setRepeat} label="Repetir todos os meses" hint={repeat ? 'Vale para todos os meses (um valor específico de um mês tem prioridade)' : `Vale só para ${monthLabel(month)}`} />
      </div>
    </Modal>
  );
}
