import { accountBalance, cardInvoice, invoiceDueDate, invoiceMonthFor, monthTotals, occurrences, pendingRecurrenceRows, blankTx, budgetsForMonth } from '../src/lib/finance';
import { parseOFX, parseCSV } from '../src/lib/io';
import { DEFAULT_SETTINGS, type Data } from '../src/lib/types';
import { parseMoney, dayInMonth } from '../src/lib/utils';

let fail = 0;
const eq = (name: string, a: unknown, b: unknown) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` → got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`}`);
};

const card = { id: 'c1', name: 'Card', brand: 'visa', credit_limit: 1000, closing_day: 5, due_day: 12, account_id: 'a1', color: '#000', is_default: true, archived: false };
eq('compra antes do fechamento', invoiceMonthFor(card, '2026-03-04'), '2026-03');
eq('compra no dia do fechamento', invoiceMonthFor(card, '2026-03-05'), '2026-04');
eq('vencimento mesmo mês', invoiceDueDate(card, '2026-03'), '2026-03-12');
const card2 = { ...card, closing_day: 28, due_day: 5 };
eq('vencimento mês seguinte', invoiceDueDate(card2, '2026-03'), '2026-04-05');
eq('dia 31 em fevereiro', dayInMonth('2026-02', 31), '2026-02-28');
eq('parseMoney br', parseMoney('1.234,56'), 1234.56);
eq('parseMoney us', parseMoney('1234.56'), 1234.56);

const data: Data = { accounts: [{ id: 'a1', name: 'Banco', kind: 'checking', initial_balance: 1000, currency: 'BRL', color: '', icon: '', include_in_total: true, favorite: true, archived: false }, { id: 'a2', name: 'Poup', kind: 'savings', initial_balance: 0, currency: 'BRL', color: '', icon: '', include_in_total: true, favorite: false, archived: false }],
  cards: [card], categories: [], tags: [], recurrences: [], budgets: [], goals: [], goal_entries: [],
  transactions: [
    blankTx({ type: 'income', amount: 500, date: '2026-03-01', account_id: 'a1', paid: true }),
    blankTx({ type: 'expense', amount: 200, date: '2026-03-02', account_id: 'a1', paid: true }),
    blankTx({ type: 'expense', amount: 100, date: '2026-03-20', account_id: 'a1', paid: false }),
    blankTx({ type: 'transfer', amount: 300, date: '2026-03-03', account_id: 'a1', to_account_id: 'a2', paid: true }),
    blankTx({ type: 'expense', amount: 150, date: '2026-03-04', card_id: 'c1', invoice_month: '2026-03' }),
    blankTx({ type: 'income', amount: 50, date: '2026-03-04', card_id: 'c1', invoice_month: '2026-03' }),
    blankTx({ type: 'invoice_payment', amount: 60, date: '2026-03-10', account_id: 'a1', card_id: 'c1', invoice_month: '2026-03' }),
  ] };
eq('saldo atual a1', accountBalance(data, data.accounts[0], { until: '2026-03-15' }), 1000 + 500 - 200 - 300 - 60);
eq('saldo previsto a1', accountBalance(data, data.accounts[0], { until: '2026-03-31', projected: true }), 840);
eq('saldo a2', accountBalance(data, data.accounts[1], { until: '2026-03-31' }), 300);
const inv = cardInvoice(data, card, '2026-03');
eq('fatura total (compra - estorno)', inv.total, 100);
eq('fatura restante', inv.remaining, 40);
const mt = monthTotals(data, '2026-03', DEFAULT_SETTINGS);
eq('totais do mês', [mt.income, mt.expense], [500, 450]);

const rec = { id: 'r1', type: 'expense' as const, description: 'Aluguel', amount: 1000, frequency: 'monthly' as const, start_date: '2026-01-31', end_date: null, skipped_dates: ['2026-03-31'], account_id: 'a1', to_account_id: null, card_id: null, category_id: null, tag_ids: [], notes: null, active: true };
eq('ocorrências mensais (dia 31, pulando março)', occurrences(rec, '2026-05-31'), ['2026-01-31', '2026-02-28', '2026-04-30', '2026-05-31']);
const d2 = { ...data, recurrences: [rec], transactions: [blankTx({ recurrence_id: 'r1', date: '2026-01-31', amount: 1000, account_id: 'a1' })] };
eq('recorrências pendentes até abril', pendingRecurrenceRows(d2, '2026-04').map((t) => t.date), ['2026-02-28', '2026-04-30']);

const db = { ...data, budgets: [{ id: 'b1', category_id: 'x', month: null, amount: 100 }, { id: 'b2', category_id: 'x', month: '2026-03', amount: 200 }] };
eq('orçamento do mês sobrepõe o repetido', budgetsForMonth(db, '2026-03').get('x')?.amount, 200);
eq('orçamento repetido em outro mês', budgetsForMonth(db, '2026-04').get('x')?.amount, 100);

const ofx = `<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260305120000[-3:BRT]<TRNAMT>-45.90<FITID>1<MEMO>PADARIA</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20260306<TRNAMT>1500.00<FITID>2<NAME>SALARIO</STMTTRN></BANKTRANLIST></OFX>`;
eq('OFX', parseOFX(ofx).map((r) => [r.date, r.amount, r.description]), [['2026-03-05', -45.9, 'PADARIA'], ['2026-03-06', 1500, 'SALARIO']]);
eq('CSV', parseCSV('Data;Descrição;Valor\n05/03/2026;Mercado;-1.234,50\n06/03/2026;"Pix, recebido";200,00').map((r) => [r.date, r.amount, r.description]), [['2026-03-05', -1234.5, 'Mercado'], ['2026-03-06', 200, 'Pix, recebido']]);

console.log(fail ? `\n${fail} falha(s)` : '\nTodos os testes passaram');
process.exit(fail ? 1 : 0);
