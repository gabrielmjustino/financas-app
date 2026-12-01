import type { Data, Transaction } from './types';
import { parseMoney, round2 } from './utils';
import { txLabel } from './finance';

export interface ImportedRow { date: string; description: string; amount: number; fitid?: string }

/** Lê um extrato OFX (SGML ou XML). Valores negativos = despesa. */
export function parseOFX(text: string): ImportedRow[] {
  const rows: ImportedRow[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  const get = (b: string, tag: string) => {
    const m = b.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i'));
    return m ? m[1].trim() : '';
  };
  for (const b of blocks) {
    const dt = get(b, 'DTPOSTED');
    const amt = Number(get(b, 'TRNAMT').replace(',', '.'));
    if (!dt || !Number.isFinite(amt)) continue;
    rows.push({
      date: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`,
      description: get(b, 'MEMO') || get(b, 'NAME') || 'Lançamento importado',
      amount: round2(amt),
      fitid: get(b, 'FITID') || undefined,
    });
  }
  return rows;
}

function splitCSVLine(line: string, sep: string) {
  const out: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (c === sep && !q) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const normDate = (s: string) => {
  const t = s.trim();
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
};

/** CSV/planilha: detecta colunas de data, descrição e valor pelo cabeçalho. */
export function parseCSV(text: string): ImportedRow[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
  const header = splitCSVLine(lines[0], sep).map((h) => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const find = (...names: string[]) => header.findIndex((h) => names.some((n) => h.includes(n)));
  const iDate = find('data', 'date');
  const iDesc = find('descri', 'histor', 'memo', 'title', 'titulo', 'estabelecimento', 'lancamento');
  const iVal = find('valor', 'amount', 'value', 'quantia');
  const iType = find('tipo', 'type');
  if (iDate < 0 || iVal < 0) throw new Error('Não encontrei as colunas "Data" e "Valor" no cabeçalho do arquivo.');
  const rows: ImportedRow[] = [];
  for (const line of lines.slice(1)) {
    const c = splitCSVLine(line, sep);
    const date = normDate(c[iDate] || '');
    if (!date) continue;
    let amount = parseMoney(c[iVal] || '0');
    const type = iType >= 0 ? (c[iType] || '').toLowerCase() : '';
    if (amount > 0 && (type.startsWith('desp') || type.startsWith('deb') || type === 'expense')) amount = -amount;
    rows.push({ date, description: (iDesc >= 0 ? c[iDesc] : '') || 'Lançamento importado', amount: round2(amount) });
  }
  return rows;
}

const TYPE_LABEL: Record<Transaction['type'], string> = { income: 'Receita', expense: 'Despesa', transfer: 'Transferência', invoice_payment: 'Pagamento de fatura' };

export function exportCSV(data: Data, txs: Transaction[]) {
  const name = (arr: { id: string; name: string }[], id: string | null) => (id ? arr.find((x) => x.id === id)?.name ?? '' : '');
  const esc = (v: string | number) => {
    const s = String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['Data', 'Descrição', 'Tipo', 'Valor', 'Situação', 'Conta', 'Conta destino', 'Cartão', 'Fatura', 'Categoria', 'Tags', 'Observação'];
  const lines = txs.map((t) => [
    t.date.split('-').reverse().join('/'), txLabel(t), TYPE_LABEL[t.type],
    (t.type === 'expense' || t.type === 'invoice_payment' ? -t.amount : t.amount).toFixed(2).replace('.', ','),
    t.paid ? 'Pago' : 'Pendente', name(data.accounts, t.account_id), name(data.accounts, t.to_account_id),
    name(data.cards, t.card_id), t.invoice_month ?? '', name(data.categories, t.category_id),
    t.tag_ids.map((id) => name(data.tags, id)).join(', '), t.notes ?? '',
  ].map(esc).join(';'));
  return '﻿' + [head.join(';'), ...lines].join('\n');
}

export function download(filename: string, content: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
