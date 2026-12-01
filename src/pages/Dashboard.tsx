import { Link } from 'react-router-dom';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { AlertCircle, ArrowDownCircle, ArrowUpCircle, ChevronRight, Wallet } from 'lucide-react';
import { useStore } from '../store';
import { Empty, IconBubble, Money, Progress } from '../components/ui';
import {
  accountBalance, budgetsForMonth, byCategory, cardInvoice, cardUsed, currentInvoiceMonth, invoiceMonthDueIn,
  lastMonths, monthTotals, monthlySeries, rootCategoryId, STATUS_LABEL, toMain, totalBalance, txLabel,
} from '../lib/finance';
import { addDays, endOfMonth, fmtDate, fmtMoney, monthShort, sum, todayISO } from '../lib/utils';
import type { ReactNode } from 'react';

function Widget({ title, link, children }: { title: string; link?: string; children: ReactNode }) {
  return (
    <section className="card p-4 md:p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold">{title}</h2>
        {link && <Link to={link} className="text-xs font-semibold text-brand-600 flex items-center">Ver tudo <ChevronRight size={14} /></Link>}
      </div>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const { data, settings, month, user, money } = useStore();
  const totals = monthTotals(data, month, settings);
  const balanceNow = totalBalance(data, settings);
  const balanceEnd = totalBalance(data, settings, { until: endOfMonth(month), projected: true });
  const firstName = user.name.split(' ')[0];

  const widgets: Record<string, ReactNode> = {
    summary: (
      <section className="card p-5 bg-gradient-to-br from-brand-600 to-brand-700 text-white border-0">
        <p className="text-sm text-brand-100">Olá, {firstName}! Saldo geral</p>
        <p className="text-3xl font-bold mt-1 tabular-nums">{money(balanceNow)}</p>
        <p className="text-xs text-brand-100 mt-1">Previsto para o fim do mês: {money(balanceEnd)}</p>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <div className="bg-white/10 rounded-xl p-3 flex items-center gap-2">
            <ArrowUpCircle className="text-green-300 shrink-0" />
            <div className="min-w-0"><p className="text-xs text-brand-100">Receitas</p><p className="font-semibold tabular-nums truncate">{money(totals.income)}</p></div>
          </div>
          <div className="bg-white/10 rounded-xl p-3 flex items-center gap-2">
            <ArrowDownCircle className="text-red-300 shrink-0" />
            <div className="min-w-0"><p className="text-xs text-brand-100">Despesas</p><p className="font-semibold tabular-nums truncate">{money(totals.expense)}</p></div>
          </div>
        </div>
      </section>
    ),
    accounts: <AccountsWidget />,
    cards: <CardsWidget />,
    pending: <PendingWidget />,
    expensesByCategory: <CategoryWidget />,
    balance: <BalanceWidget />,
    planning: <PlanningWidget />,
    goals: <GoalsWidget />,
  };

  const visible = settings.widgets.filter((w) => w.visible && widgets[w.id]);
  return (
    <div className="grid gap-4 md:grid-cols-2 items-start">
      {visible.map((w) => (
        <div key={w.id} className={w.id === 'summary' ? 'md:col-span-2' : ''}>{widgets[w.id]}</div>
      ))}
      {visible.length === 0 && <Empty title="Nenhum widget visível" text="Escolha os widgets em Configurações › Tela inicial." />}
    </div>
  );
}

function AccountsWidget() {
  const { data, settings } = useStore();
  const accs = data.accounts.filter((a) => !a.archived);
  const total = sum(accs.filter((a) => a.include_in_total).map((a) => toMain(accountBalance(data, a), a.currency, settings)));
  return (
    <Widget title="Contas" link="/contas">
      {accs.length === 0 ? <Empty title="Nenhuma conta" /> : (
        <ul className="divide-y divide-slate-100">
          {accs.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2.5">
              <IconBubble icon={a.icon} color={a.color} size={36} />
              <span className="flex-1 text-sm font-medium truncate">{a.name}{!a.include_in_total && <span className="text-xs text-slate-400"> (fora do total)</span>}</span>
              <Money value={accountBalance(data, a)} currency={a.currency} className="text-sm font-semibold" colored />
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-between border-t border-slate-100 pt-3 mt-1 text-sm">
        <span className="text-slate-500">Total</span>
        <Money value={total} className="font-bold" />
      </div>
    </Widget>
  );
}

function CardsWidget() {
  const { data, month } = useStore();
  const cards = data.cards.filter((c) => !c.archived);
  return (
    <Widget title="Cartões de crédito" link="/cartoes">
      {cards.length === 0 ? (
        <Empty title="Nenhum cartão" text="Cadastre seus cartões para acompanhar as faturas." action={<Link to="/cartoes" className="btn btn-outline btn-sm">Adicionar cartão</Link>} />
      ) : (
        <ul className="space-y-3">
          {cards.map((c) => {
            const inv = cardInvoice(data, c, invoiceMonthDueIn(c, month));
            const used = cardUsed(data, c);
            return (
              <li key={c.id}>
                <Link to={`/cartoes/${c.id}?fatura=${inv.month}`} className="flex items-center gap-3">
                  <IconBubble icon="💳" color={c.color} size={36} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{c.name}</p>
                    <p className="text-xs text-slate-400">Fatura {STATUS_LABEL[inv.status].toLowerCase()} · vence {fmtDate(inv.due)}</p>
                  </div>
                  <Money value={inv.total} className="text-sm font-semibold" />
                </Link>
                {c.credit_limit > 0 && (
                  <div className="mt-2">
                    <Progress value={used} max={c.credit_limit} color={c.color} />
                    <p className="text-[11px] text-slate-400 mt-1">Disponível <Money value={c.credit_limit - used} /> de <Money value={c.credit_limit} /></p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {cards.length > 0 && <p className="text-[11px] text-slate-400 mt-3">Fatura que vence no mês selecionado. Atual: {cards.map((c) => monthShort(currentInvoiceMonth(c))).join(', ')}</p>}
    </Widget>
  );
}

function PendingWidget() {
  const { data, openTx, patch, toast } = useStore();
  const today = todayISO();
  const limit = addDays(today, 7);
  const items = data.transactions
    .filter((t) => !t.paid && !t.ignored && !t.card_id && t.type !== 'invoice_payment' && t.date <= limit)
    .sort((a, b) => a.date.localeCompare(b.date));
  const invoices = data.cards.filter((c) => !c.archived).flatMap((c) => {
    const out = [];
    for (const m of lastMonths(currentInvoiceMonth(c), 4)) {
      const inv = cardInvoice(data, c, m);
      if ((inv.status === 'overdue' || inv.status === 'closed') && inv.remaining > 0 && inv.due <= limit) out.push(inv);
    }
    return out;
  });
  return (
    <Widget title="Pendências (próximos 7 dias)" link="/transacoes">
      {items.length === 0 && invoices.length === 0 ? (
        <Empty icon="🎉" title="Tudo em dia" />
      ) : (
        <ul className="divide-y divide-slate-100">
          {invoices.map((inv) => (
            <li key={inv.card.id + inv.month} className="py-2.5">
              <Link to={`/cartoes/${inv.card.id}?fatura=${inv.month}`} className="flex items-center gap-3">
                <IconBubble icon="💳" color={inv.card.color} size={32} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">Fatura {inv.card.name}</p>
                  <p className={`text-xs ${inv.status === 'overdue' ? 'text-red-600' : 'text-slate-400'}`}>{inv.status === 'overdue' ? 'Vencida' : 'Vence'} em {fmtDate(inv.due)}</p>
                </div>
                <Money value={-inv.remaining} className="text-sm font-semibold" colored />
              </Link>
            </li>
          ))}
          {items.map((t) => {
            const overdue = t.date < today;
            return (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <button className="flex-1 min-w-0 text-left cursor-pointer" onClick={() => openTx(t)}>
                  <p className="text-sm font-medium truncate flex items-center gap-1">{overdue && <AlertCircle size={14} className="text-red-600" />}{txLabel(t)}</p>
                  <p className={`text-xs ${overdue ? 'text-red-600' : 'text-slate-400'}`}>{overdue ? 'Atrasado' : 'Vence'} · {fmtDate(t.date)}</p>
                </button>
                <Money value={t.type === 'income' ? t.amount : -t.amount} className="text-sm font-semibold" colored />
                <button className="btn btn-outline btn-sm" onClick={() => { patch('transactions', t.id, { paid: true }); toast(t.type === 'income' ? 'Marcado como recebido' : 'Marcado como pago'); }}>
                  {t.type === 'income' ? 'Receber' : 'Pagar'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Widget>
  );
}

function CategoryWidget() {
  const { data, month, settings, money } = useStore();
  const rows = byCategory(data, month, 'expense');
  const total = sum(rows.map((r) => r.value));
  return (
    <Widget title="Despesas por categoria" link="/relatorios">
      {rows.length === 0 ? <Empty title="Sem despesas neste mês" /> : (
        <div className="flex items-center gap-4">
          <div className="w-36 h-36 shrink-0 relative">
              <PieChart width={144} height={144}>
                <Pie data={rows} dataKey="value" innerRadius={45} outerRadius={68} paddingAngle={2} stroke="none">
                  {rows.map((r) => <Cell key={r.id ?? 'none'} fill={r.category?.color ?? '#94a3b8'} />)}
                </Pie>
                <Tooltip formatter={(v) => fmtMoney(Number(v), settings.currency)} />
              </PieChart>
          </div>
          <ul className="flex-1 min-w-0 space-y-1.5">
            {rows.slice(0, 6).map((r) => (
              <li key={r.id ?? 'none'} className="flex items-center gap-2 text-sm">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.category?.color ?? '#94a3b8' }} />
                <span className="flex-1 truncate">{r.category ? `${r.category.icon} ${r.category.name}` : 'Sem categoria'}</span>
                <span className="text-xs text-slate-400">{Math.round((r.value / total) * 100)}%</span>
              </li>
            ))}
            <li className="text-xs text-slate-500 pt-1">Total: <b>{money(total)}</b></li>
          </ul>
        </div>
      )}
    </Widget>
  );
}

function BalanceWidget() {
  const { data, month, settings } = useStore();
  const series = monthlySeries(data, settings, lastMonths(month, 6)).map((s) => ({ ...s, label: monthShort(s.month) }));
  return (
    <Widget title="Balanço mensal" link="/relatorios">
      <div className="h-48">
        <ResponsiveContainer>
          <BarChart data={series} barGap={2}>
            <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
            <Tooltip formatter={(v, n) => [fmtMoney(Number(v), settings.currency), n === 'income' ? 'Receitas' : 'Despesas']} cursor={{ fill: '#f1f5f9' }} />
            <Bar dataKey="income" fill="#16a34a" radius={[4, 4, 0, 0]} />
            <Bar dataKey="expense" fill="#dc2626" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Widget>
  );
}

function PlanningWidget() {
  const { data, month } = useStore();
  const budgets = budgetsForMonth(data, month);
  const spent = byCategory(data, month, 'expense');
  const entries = [...budgets.entries()].filter(([cid]) => cid);
  const totalBudget = sum(entries.map(([, b]) => b.amount));
  const totalSpent = sum(entries.map(([cid]) => spent.find((s) => s.id === rootCategoryId(data.categories, cid))?.value ?? 0));
  return (
    <Widget title="Planejamento do mês" link="/planejamento">
      {entries.length === 0 ? (
        <Empty title="Sem planejamento" text="Defina limites de gastos por categoria." action={<Link to="/planejamento" className="btn btn-outline btn-sm">Planejar mês</Link>} />
      ) : (
        <>
          <div className="flex justify-between text-sm mb-2"><span>Gasto <Money value={totalSpent} className="font-semibold" /></span><span className="text-slate-400">de <Money value={totalBudget} /></span></div>
          <Progress value={totalSpent} max={totalBudget} />
          <ul className="mt-4 space-y-3">
            {entries.slice(0, 4).map(([cid, b]) => {
              const cat = data.categories.find((c) => c.id === cid);
              const s = spent.find((x) => x.id === cid)?.value ?? 0;
              return (
                <li key={cid}>
                  <div className="flex justify-between text-xs mb-1"><span>{cat?.icon} {cat?.name}</span><span><Money value={s} /> / <Money value={b.amount} /></span></div>
                  <Progress value={s} max={b.amount} />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Widget>
  );
}

function GoalsWidget() {
  const { data } = useStore();
  const goals = data.goals.filter((g) => !g.done);
  return (
    <Widget title="Objetivos" link="/objetivos">
      {goals.length === 0 ? (
        <Empty icon={<Wallet className="mx-auto text-slate-300" size={36} />} title="Nenhum objetivo" action={<Link to="/objetivos" className="btn btn-outline btn-sm">Criar objetivo</Link>} />
      ) : (
        <ul className="space-y-3">
          {goals.slice(0, 4).map((g) => {
            const saved = sum(data.goal_entries.filter((e) => e.goal_id === g.id).map((e) => e.amount));
            return (
              <li key={g.id}>
                <div className="flex items-center gap-2 mb-1 text-sm"><span>{g.icon}</span><span className="flex-1 truncate font-medium">{g.name}</span><span className="text-xs text-slate-500"><Money value={saved} /> / <Money value={g.target} /></span></div>
                <Progress value={saved} max={g.target} color={g.color} />
              </li>
            );
          })}
        </ul>
      )}
    </Widget>
  );
}
