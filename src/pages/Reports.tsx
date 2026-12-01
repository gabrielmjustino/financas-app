import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '../store';
import { Empty, Field, Money, PageHeader, Segmented } from '../components/ui';
import { byCategory, lastMonths, monthlySeries } from '../lib/finance';
import type { Data } from '../lib/types';
import { currentMonth, endOfMonth, fmtMoney, monthShort, sum } from '../lib/utils';

type Tab = 'expense' | 'income' | 'flow' | 'equity' | 'tags' | 'cards';
type Period = '1' | '3' | '6' | '12' | 'year';

export default function Reports() {
  const { data, settings } = useStore();
  const [tab, setTab] = useState<Tab>('expense');
  const [period, setPeriod] = useState<Period>('1');
  const [end, setEnd] = useState(currentMonth());
  const [accountId, setAccountId] = useState('');
  const [drill, setDrill] = useState<string | null>(null);

  const months = period === 'year' ? Array.from({ length: 12 }, (_, i) => `${end.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`) : lastMonths(end, Number(period));
  const range = { from: `${months[0]}-01`, to: endOfMonth(months[months.length - 1]) };
  const fdata: Data = useMemo(() => (accountId ? { ...data, transactions: data.transactions.filter((t) => (accountId.startsWith('card:') ? t.card_id === accountId.slice(5) : t.account_id === accountId || t.to_account_id === accountId)) } : data), [data, accountId]);
  const money = (v: unknown) => fmtMoney(Number(v), settings.currency);

  return (
    <div>
      <PageHeader title="Relatórios" />
      <div className="card p-3 mb-4 flex flex-wrap gap-3 items-end">
        <Field label="Período">
          <select className="input" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            <option value="1">Mês</option><option value="3">Últimos 3 meses</option><option value="6">Últimos 6 meses</option>
            <option value="12">Últimos 12 meses</option><option value="year">Ano</option>
          </select>
        </Field>
        <Field label={period === 'year' ? 'Ano' : period === '1' ? 'Mês' : 'Até'}>
          {period === 'year'
            ? <select className="input" value={end.slice(0, 4)} onChange={(e) => setEnd(`${e.target.value}-12`)}>{Array.from({ length: 8 }, (_, i) => String(Number(currentMonth().slice(0, 4)) - 5 + i)).map((y) => <option key={y}>{y}</option>)}</select>
            : <input type="month" className="input" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} />}
        </Field>
        <Field label="Conta / cartão">
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Todas</option>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
            {data.cards.map((c) => <option key={c.id} value={`card:${c.id}`}>💳 {c.name}</option>)}
          </select>
        </Field>
      </div>

      <div className="overflow-x-auto mb-4">
        <Segmented value={tab} onChange={(t) => { setTab(t); setDrill(null); }} options={[
          { value: 'expense', label: 'Despesas por categoria' }, { value: 'income', label: 'Receitas por categoria' },
          { value: 'flow', label: 'Entradas x saídas' }, { value: 'equity', label: 'Evolução do saldo' },
          { value: 'tags', label: 'Por tag' }, { value: 'cards', label: 'Cartões' },
        ]} />
      </div>

      {(tab === 'expense' || tab === 'income') && <CategoryReport data={fdata} range={range} kind={tab} drill={drill} setDrill={setDrill} />}

      {tab === 'flow' && (() => {
        const series = monthlySeries(fdata, settings, months).map((s) => ({ ...s, label: monthShort(s.month) }));
        const inc = sum(series.map((s) => s.income)), exp = sum(series.map((s) => s.expense));
        return (
          <div className="card p-4">
            <div className="grid grid-cols-3 gap-2 mb-4 text-sm">
              <div><p className="text-xs text-slate-500">Receitas</p><Money value={inc} className="font-bold pos" /></div>
              <div><p className="text-xs text-slate-500">Despesas</p><Money value={exp} className="font-bold neg" /></div>
              <div><p className="text-xs text-slate-500">Resultado</p><Money value={inc - exp} className="font-bold" colored /></div>
            </div>
            <div className="h-72">
              <ResponsiveContainer>
                <BarChart data={series}>
                  <CartesianGrid vertical={false} stroke="#eef2f7" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={70} tickFormatter={(v) => fmtMoney(v, settings.currency).replace(/,\d\d$/, '')} />
                  <Tooltip formatter={money} cursor={{ fill: '#f1f5f9' }} />
                  <Legend />
                  <Bar name="Receitas" dataKey="income" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  <Bar name="Despesas" dataKey="expense" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      })()}

      {tab === 'equity' && (() => {
        const series = monthlySeries(fdata, settings, months.length < 3 ? lastMonths(end, 6) : months).map((s) => ({ ...s, label: monthShort(s.month) }));
        return (
          <div className="card p-4">
            <p className="text-sm text-slate-500 mb-2">Saldo total previsto no fim de cada mês</p>
            <div className="h-72">
              <ResponsiveContainer>
                <LineChart data={series}>
                  <CartesianGrid vertical={false} stroke="#eef2f7" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={70} tickFormatter={(v) => fmtMoney(v, settings.currency).replace(/,\d\d$/, '')} />
                  <Tooltip formatter={money} />
                  <Line name="Saldo" type="monotone" dataKey="total" stroke="#1d4ed8" strokeWidth={3} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      })()}

      {tab === 'tags' && (() => {
        const rows = data.tags.map((tag) => {
          const txs = fdata.transactions.filter((t) => !t.ignored && t.tag_ids.includes(tag.id) && t.date >= range.from && t.date <= range.to);
          return { tag, expense: sum(txs.filter((t) => t.type === 'expense').map((t) => t.amount)), income: sum(txs.filter((t) => t.type === 'income' && !t.card_id).map((t) => t.amount)) };
        }).filter((r) => r.expense || r.income).sort((a, b) => b.expense - a.expense);
        return (
          <div className="card">
            {rows.length === 0 ? <Empty title="Nenhum lançamento com tags no período" /> : (
              <ul className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <li key={r.tag.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <span className="w-3 h-3 rounded-full" style={{ background: r.tag.color }} />
                    <span className="flex-1 font-medium">#{r.tag.name}</span>
                    {r.income > 0 && <Money value={r.income} className="pos" sign />}
                    <Money value={-r.expense} colored />
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })()}

      {tab === 'cards' && (() => {
        const cards = data.cards;
        if (!cards.length) return <div className="card"><Empty title="Nenhum cartão cadastrado" /></div>;
        const ms = months.length < 3 ? lastMonths(end, 6) : months;
        const series = ms.map((m) => {
          const row: Record<string, string | number> = { label: monthShort(m) };
          for (const c of cards) row[c.id] = sum(data.transactions.filter((t) => t.card_id === c.id && t.invoice_month === m && !t.ignored && (t.type === 'expense' || t.type === 'income')).map((t) => (t.type === 'expense' ? t.amount : -t.amount)));
          return row;
        });
        const cardRange = { from: `${ms[0]}-01`, to: endOfMonth(ms[ms.length - 1]) };
        const cardData = { ...data, transactions: data.transactions.filter((t) => t.card_id) };
        const cats = byCategory(cardData, cardRange, 'expense');
        return (
          <div className="space-y-4">
            <div className="card p-4">
              <p className="text-sm text-slate-500 mb-2">Valor das faturas por mês</p>
              <div className="h-72">
                <ResponsiveContainer>
                  <BarChart data={series}>
                    <CartesianGrid vertical={false} stroke="#eef2f7" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} width={70} tickFormatter={(v) => fmtMoney(v, settings.currency).replace(/,\d\d$/, '')} />
                    <Tooltip formatter={money} cursor={{ fill: '#f1f5f9' }} />
                    <Legend />
                    {cards.map((c) => <Bar key={c.id} name={c.name} dataKey={c.id} stackId="a" fill={c.color} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card p-4">
              <p className="text-sm font-semibold mb-2">Gastos no cartão por categoria</p>
              <ul className="space-y-2">
                {cats.map((r) => (
                  <li key={r.id ?? 'none'} className="flex items-center gap-2 text-sm">
                    <span>{r.category?.icon ?? '❔'}</span><span className="flex-1">{r.category?.name ?? 'Sem categoria'}</span><Money value={r.value} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function CategoryReport({ data, range, kind, drill, setDrill }: { data: Data; range: { from: string; to: string }; kind: 'income' | 'expense'; drill: string | null; setDrill(id: string | null): void }) {
  const { settings } = useStore();
  let rows = byCategory(data, range, kind);
  if (drill) {
    const ids = new Set([drill, ...data.categories.filter((c) => c.parent_id === drill).map((c) => c.id)]);
    const sub = { ...data, transactions: data.transactions.filter((t) => ids.has(t.category_id ?? '')) };
    rows = byCategory(sub, range, kind, { rollup: false });
  }
  const total = sum(rows.map((r) => r.value));
  const parent = drill ? data.categories.find((c) => c.id === drill) : null;
  if (!rows.length) return <div className="card"><Empty title={`Nenhuma ${kind === 'expense' ? 'despesa' : 'receita'} no período`} /></div>;
  return (
    <div className="card p-4 grid md:grid-cols-2 gap-6 items-center">
      <div className="h-72 relative">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="id" innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="none" onClick={(e) => { const id = (e as { id?: string }).id; if (!drill && id && data.categories.some((c) => c.parent_id === id)) setDrill(id); }}>
              {rows.map((r, i) => <Cell key={r.id ?? 'none'} fill={drill ? `hsl(${(i * 47) % 360} 65% 50%)` : r.category?.color ?? '#94a3b8'} className="cursor-pointer" />)}
            </Pie>
            <Tooltip formatter={(v) => fmtMoney(Number(v), settings.currency)} labelFormatter={() => ''} />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 grid place-items-center pointer-events-none text-center">
          <div><p className="text-xs text-slate-500">{parent ? parent.name : 'Total'}</p><Money value={total} className="font-bold" /></div>
        </div>
      </div>
      <div>
        {drill && <button className="text-sm text-brand-600 font-semibold mb-2 cursor-pointer" onClick={() => setDrill(null)}>← Voltar para todas as categorias</button>}
        <ul className="space-y-2">
          {rows.map((r, i) => {
            const hasSubs = !drill && r.id && data.categories.some((c) => c.parent_id === r.id);
            return (
              <li key={r.id ?? 'none'}>
                <button className="w-full flex items-center gap-2 text-sm text-left cursor-pointer disabled:cursor-default" disabled={!hasSubs} onClick={() => r.id && setDrill(r.id)}>
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ background: drill ? `hsl(${(i * 47) % 360} 65% 50%)` : r.category?.color ?? '#94a3b8' }} />
                  <span className="flex-1 truncate">{r.category ? `${r.category.icon} ${r.category.name}` : 'Sem categoria'}{hasSubs && <span className="text-slate-400"> ›</span>}</span>
                  <span className="text-xs text-slate-400 w-10 text-right">{Math.round((r.value / total) * 100)}%</span>
                  <Money value={r.value} className="w-28 text-right font-medium" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

