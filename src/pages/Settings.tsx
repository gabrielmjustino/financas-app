import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Bell, Download, FileUp, Home, LogOut, Plane, Trash2, Upload, Wallet } from 'lucide-react';
import { useAuth, useStore } from '../store';
import { CategorySelect, Field, Modal, PageHeader, Toggle } from '../components/ui';
import { blankTx, invoiceMonthFor } from '../lib/finance';
import { download, exportCSV, parseCSV, parseOFX, type ImportedRow } from '../lib/io';
import { TABLES, WIDGETS, type Data } from '../lib/types';
import { CURRENCIES, fmtDate, fmtMoney, parseMoney, round2, uid } from '../lib/utils';

function Section({ id, icon, title, children }: { id?: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section id={id} className="card p-4 md:p-5 scroll-mt-20">
      <h2 className="font-semibold flex items-center gap-2 mb-3">{icon} {title}</h2>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const { data, settings, saveSettings, add, toast, remove, reload, backend } = useStore();
  const [importOpen, setImportOpen] = useState(false);
  const [rates, setRates] = useState(() => Object.fromEntries(Object.entries(settings.rates).map(([k, v]) => [k, String(v).replace('.', ',')])));
  const [travel, setTravel] = useState(settings.travel ?? { active: false, name: '', currency: 'USD', rate: settings.rates.USD ?? 5, tagId: null });
  const restoreRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (location.hash === '#importar') setImportOpen(true);
  }, []);

  const moveWidget = (i: number, d: -1 | 1) => {
    const w = [...settings.widgets];
    const j = i + d;
    if (j < 0 || j >= w.length) return;
    [w[i], w[j]] = [w[j], w[i]];
    saveSettings({ widgets: w });
  };

  async function toggleNotifications(v: boolean) {
    if (v) {
      if (typeof Notification === 'undefined') return toast('Este navegador não suporta notificações.', 'error');
      const p = await Notification.requestPermission();
      if (p !== 'granted') return toast('Permissão de notificação negada pelo navegador.', 'error');
      localStorage.removeItem('financas-last-reminder');
    }
    saveSettings({ notifications: v });
  }

  async function saveTravel(active: boolean) {
    if (active && !travel.name.trim()) return toast('Dê um nome à viagem', 'error');
    let tagId = travel.tagId;
    if (active && (!tagId || !data.tags.some((t) => t.id === tagId))) {
      tagId = uid();
      await add('tags', { id: tagId, name: travel.name.trim().toLowerCase().replace(/\s+/g, '-'), color: '#eab308' });
    }
    const t = { ...travel, active, tagId, rate: parseMoney(String(travel.rate)) };
    setTravel(t);
    await saveSettings({ travel: t });
    toast(active ? 'Modo viagem ativado' : 'Modo viagem desativado');
  }

  function backup() {
    download(`financas-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'financas', version: 1, exportedAt: new Date().toISOString(), data, settings }, null, 1), 'application/json');
  }

  async function restore(file: File) {
    try {
      const json = JSON.parse(await file.text());
      if (json.app !== 'financas' || !json.data) throw new Error('Arquivo de backup inválido.');
      if (!confirm('Restaurar o backup vai SUBSTITUIR todos os dados atuais. Continuar?')) return;
      await wipe(false);
      const d = json.data as Data;
      d.categories = [...d.categories].sort((a, b) => Number(Boolean(a.parent_id)) - Number(Boolean(b.parent_id)));
      for (const t of TABLES) if (d[t]?.length) await backend.insert(t, d[t] as object[]);
      await backend.saveSettings({ ...json.settings, seeded: true });
      await reload();
      toast('Backup restaurado');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function wipe(ask = true) {
    if (ask && prompt('Isto apaga TODOS os seus dados. Digite APAGAR para confirmar.') !== 'APAGAR') return;
    for (const t of [...TABLES].reverse()) {
      const ids = (data[t] as { id: string }[]).map((r) => r.id);
      if (t === 'categories') {
        // subcategorias antes das principais
        const subs = data.categories.filter((c) => c.parent_id).map((c) => c.id);
        await remove('categories', subs);
        await remove('categories', ids.filter((id) => !subs.includes(id)));
      } else await remove(t, ids);
    }
    if (ask) {
      await backend.saveSettings({ ...settings, seeded: false });
      await reload();
      toast('Dados apagados');
    }
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <PageHeader title="Configurações" />

      <section className="card p-4 flex items-center gap-3">
        {user?.avatar ? <img src={user.avatar} className="w-12 h-12 rounded-full" alt="" referrerPolicy="no-referrer" /> : <div className="w-12 h-12 rounded-full bg-brand-100 grid place-items-center font-bold text-brand-700 text-lg">{user?.name[0]}</div>}
        <div className="flex-1 min-w-0"><p className="font-semibold truncate">{user?.name}</p><p className="text-sm text-slate-400 truncate">{user?.email}</p></div>
        <button className="btn btn-outline" onClick={signOut}><LogOut size={16} /> Sair</button>
      </section>

      <Section icon={<Wallet size={18} />} title="Moedas">
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Moeda principal">
            <select className="input" value={settings.currency} onChange={(e) => saveSettings({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
        </div>
        <p className="label mt-4">Cotações (quanto vale 1 unidade em BRL) — usadas para somar contas em outras moedas</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {CURRENCIES.filter((c) => c !== 'BRL').map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm"><span className="w-10 font-semibold">{c}</span>
              <input inputMode="decimal" className="input !h-9" value={rates[c] ?? ''} onChange={(e) => setRates({ ...rates, [c]: e.target.value })} placeholder="—" />
            </label>
          ))}
        </div>
        <button className="btn btn-outline btn-sm mt-3" onClick={() => { saveSettings({ rates: Object.fromEntries(Object.entries(rates).filter(([, v]) => v).map(([k, v]) => [k, parseMoney(v)])) }); toast('Cotações salvas'); }}>Salvar cotações</button>
      </Section>

      <Section icon={<Plane size={18} />} title="Modo viagem">
        <p className="text-sm text-slate-500 mb-3">Enquanto ativo, novos lançamentos já vêm na moeda da viagem e com a tag da viagem, para você ver quanto gastou nela.</p>
        <div className="grid md:grid-cols-3 gap-3">
          <Field label="Nome da viagem"><input className="input" value={travel.name} onChange={(e) => setTravel({ ...travel, name: e.target.value })} placeholder="Ex.: Europa 2027" /></Field>
          <Field label="Moeda"><select className="input" value={travel.currency} onChange={(e) => setTravel({ ...travel, currency: e.target.value, rate: settings.rates[e.target.value] ?? 1 })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label={`Cotação (1 ${travel.currency} em ${settings.currency})`}><input inputMode="decimal" className="input" value={String(travel.rate).replace('.', ',')} onChange={(e) => setTravel({ ...travel, rate: e.target.value as unknown as number })} /></Field>
        </div>
        <div className="mt-3">
          {settings.travel?.active
            ? <button className="btn btn-danger" onClick={() => saveTravel(false)}>Encerrar modo viagem</button>
            : <button className="btn btn-primary" onClick={() => saveTravel(true)}>Ativar modo viagem</button>}
        </div>
      </Section>

      <Section icon={<Home size={18} />} title="Tela inicial">
        <p className="text-sm text-slate-500 mb-2">Escolha e ordene os blocos que aparecem no Início.</p>
        <ul className="divide-y divide-slate-100">
          {settings.widgets.map((w, i) => (
            <li key={w.id} className="flex items-center gap-2 py-1">
              <div className="flex-1"><Toggle checked={w.visible} onChange={(v) => saveSettings({ widgets: settings.widgets.map((x) => (x.id === w.id ? { ...x, visible: v } : x)) })} label={WIDGETS.find((x) => x.id === w.id)?.label ?? w.id} /></div>
              <button className="icon-btn" onClick={() => moveWidget(i, -1)} disabled={i === 0}><ArrowUp size={16} /></button>
              <button className="icon-btn" onClick={() => moveWidget(i, 1)} disabled={i === settings.widgets.length - 1}><ArrowDown size={16} /></button>
            </li>
          ))}
        </ul>
      </Section>

      <Section icon={<Bell size={18} />} title="Notificações">
        <Toggle checked={settings.notifications} onChange={toggleNotifications} label="Avisar contas pendentes" hint="Ao abrir o app, avisa sobre contas atrasadas e lançamentos com lembrete que vencem hoje ou amanhã. No iPhone funciona com o app adicionado à tela de início (iOS 16.4+)." />
      </Section>

      <Section id="importar" icon={<FileUp size={18} />} title="Importar e exportar">
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => setImportOpen(true)}><Upload size={16} /> Importar extrato (OFX, CSV)</button>
          <button className="btn btn-outline" onClick={() => download('lancamentos.csv', exportCSV(data, [...data.transactions].sort((a, b) => a.date.localeCompare(b.date))), 'text/csv')}><Download size={16} /> Exportar lançamentos (CSV/Excel)</button>
          <button className="btn btn-outline" onClick={backup}><Download size={16} /> Backup completo (JSON)</button>
          <button className="btn btn-outline" onClick={() => restoreRef.current?.click()}><Upload size={16} /> Restaurar backup</button>
          <input ref={restoreRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
        </div>
        <p className="text-xs text-slate-400 mt-2">Planilhas do Excel: salve como CSV com colunas Data, Descrição e Valor (negativo = despesa).</p>
      </Section>

      <Section icon={<Trash2 size={18} />} title="Zona de perigo">
        <button className="btn btn-danger" onClick={() => wipe(true)}>Apagar todos os meus dados</button>
      </Section>

      {importOpen && <ImportModal onClose={() => setImportOpen(false)} />}
    </div>
  );
}

function ImportModal({ onClose }: { onClose(): void }) {
  const { data, add, toast, settings } = useStore();
  const [rows, setRows] = useState<(ImportedRow & { sel: boolean; dup: boolean })[]>([]);
  const [target, setTarget] = useState(data.accounts.find((a) => a.favorite && !a.archived)?.id ?? data.accounts[0]?.id ?? '');
  const [expCat, setExpCat] = useState<string | null>(null);
  const [incCat, setIncCat] = useState<string | null>(null);
  const [paid, setPaid] = useState(true);
  const isCard = target.startsWith('card:');

  async function onFile(f: File) {
    try {
      const text = await f.text();
      const parsed = /<OFX>|<STMTTRN>/i.test(text) ? parseOFX(text) : parseCSV(text);
      if (!parsed.length) throw new Error('Nenhum lançamento encontrado no arquivo.');
      const existing = new Set(data.transactions.map((t) => `${t.date}|${round2(t.type === 'income' ? t.amount : -t.amount)}|${t.description.toLowerCase()}`));
      setRows(parsed.map((r) => {
        const dup = existing.has(`${r.date}|${r.amount}|${r.description.toLowerCase()}`);
        return { ...r, sel: !dup, dup };
      }));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function save() {
    const sel = rows.filter((r) => r.sel);
    if (!sel.length) return toast('Nada selecionado', 'error');
    if (!target) return toast('Escolha a conta ou o cartão', 'error');
    const card = isCard ? data.cards.find((c) => c.id === target.slice(5)) : undefined;
    const txs = sel.map((r) => {
      // No cartão, valores positivos no extrato normalmente são compras.
      const type = card ? (r.amount >= 0 ? 'expense' : 'income') : r.amount < 0 ? 'expense' : 'income';
      return blankTx({
        type, description: r.description, amount: Math.abs(r.amount), date: r.date,
        paid: card ? true : paid, account_id: card ? null : target, card_id: card?.id ?? null,
        invoice_month: card ? invoiceMonthFor(card, r.date) : null,
        category_id: type === 'expense' ? expCat : incCat,
      });
    });
    await add('transactions', txs);
    toast(`${txs.length} lançamento(s) importado(s)`);
    onClose();
  }

  return (
    <Modal title="Importar extrato" wide onClose={onClose} footer={rows.length > 0 && <button className="btn btn-primary" onClick={save}>Importar {rows.filter((r) => r.sel).length}</button>}>
      <div className="space-y-3">
        <input type="file" accept=".ofx,.csv,.txt,text/csv" className="input !h-auto py-2" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Importar para">
            <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
              {data.accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
              {data.cards.filter((c) => !c.archived).map((c) => <option key={c.id} value={`card:${c.id}`}>💳 {c.name} (fatura)</option>)}
            </select>
          </Field>
          {!isCard && <div className="flex items-end"><Toggle checked={paid} onChange={setPaid} label="Marcar como pagos" /></div>}
          <Field label="Categoria para despesas"><CategorySelect kind="expense" value={expCat} onChange={setExpCat} /></Field>
          <Field label="Categoria para receitas"><CategorySelect kind="income" value={incCat} onChange={setIncCat} /></Field>
        </div>
        {isCard && <p className="text-xs text-slate-500">Para cartões, valores positivos viram compras e negativos viram estornos/créditos.</p>}
        {rows.length > 0 && (
          <div className="border border-slate-100 rounded-xl max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 sticky top-0"><tr>
                <th className="p-2"><input type="checkbox" checked={rows.every((r) => r.sel)} onChange={(e) => setRows(rows.map((r) => ({ ...r, sel: e.target.checked })))} /></th>
                <th className="p-2 text-left">Data</th><th className="p-2 text-left">Descrição</th><th className="p-2 text-right">Valor</th>
              </tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={`border-t border-slate-100 ${r.dup ? 'opacity-50' : ''}`}>
                    <td className="p-2 text-center"><input type="checkbox" checked={r.sel} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, sel: e.target.checked } : x)))} /></td>
                    <td className="p-2 whitespace-nowrap">{fmtDate(r.date)}</td>
                    <td className="p-2">{r.description}{r.dup && <span className="text-xs text-amber-600"> (possível duplicado)</span>}</td>
                    <td className={`p-2 text-right whitespace-nowrap ${r.amount < 0 ? 'neg' : 'pos'}`}>{fmtMoney(r.amount, settings.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}
