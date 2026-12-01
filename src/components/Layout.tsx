import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, BarChart3, CreditCard, Eye, EyeOff, Home, LayoutGrid, ListOrdered, LogOut, Plane, Plus, PiggyBank, Settings, Star, Tags, Target, Wallet, FolderTree } from 'lucide-react';
import { useAuth, useStore } from '../store';
import { MonthPicker } from './ui';
import TransactionForm from './TransactionForm';
import { cls, fmtMoney } from '../lib/utils';
import { txLabel } from '../lib/finance';

const NAV = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/transacoes', label: 'Transações', icon: ListOrdered },
  { to: '/contas', label: 'Contas', icon: Wallet },
  { to: '/cartoes', label: 'Cartões de crédito', icon: CreditCard },
  { to: '/planejamento', label: 'Planejamento', icon: PiggyBank },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/objetivos', label: 'Objetivos', icon: Target },
  { to: '/categorias', label: 'Categorias', icon: FolderTree },
  { to: '/tags', label: 'Tags', icon: Tags },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
];
const MONTH_PAGES = ['/', '/transacoes', '/planejamento', '/contas'];

export default function Layout({ children }: { children: ReactNode }) {
  const { signOut } = useAuth();
  const { user, txModal, openTx, settings, saveSettings } = useStore();
  const [plusOpen, setPlusOpen] = useState(false);
  const loc = useLocation();
  const [params, setParams] = useSearchParams();

  // Atalhos da tela de início (?novo=expense)
  useEffect(() => {
    const novo = params.get('novo');
    if (novo) {
      openTx(novo === 'card' ? ({ _card: true } as object) : { type: novo as 'expense' });
      params.delete('novo');
      setParams(params, { replace: true });
    }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  // Atalho de teclado: N = novo lançamento
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !txModal) {
        e.preventDefault();
        openTx({ type: 'expense' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [txModal, openTx]);

  const showMonth = MONTH_PAGES.includes(loc.pathname);
  const title = NAV.find((n) => n.to === loc.pathname)?.label ?? (loc.pathname.startsWith('/cartoes') ? 'Cartão de crédito' : loc.pathname === '/mais' ? 'Mais' : '');

  return (
    <div className="min-h-dvh md:flex">
      {/* Sidebar desktop */}
      <aside className="hidden md:flex flex-col w-64 shrink-0 bg-white border-r border-slate-100 h-dvh sticky top-0">
        <div className="flex items-center gap-2 px-5 h-16">
          <img src="/favicon.svg" alt="" className="w-8 h-8" />
          <span className="font-bold text-lg">Finanças</span>
        </div>
        <div className="px-4 mb-3">
          <button className="btn btn-primary w-full" onClick={() => setPlusOpen(true)}><Plus size={18} /> Novo lançamento</button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 space-y-0.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => cls('flex items-center gap-3 px-3 h-10 rounded-xl text-sm font-medium', isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50')}>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-100 flex items-center gap-3">
          {user.avatar ? <img src={user.avatar} className="w-9 h-9 rounded-full" alt="" referrerPolicy="no-referrer" /> : <div className="w-9 h-9 rounded-full bg-brand-100 grid place-items-center font-bold text-brand-700">{user.name[0]}</div>}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold truncate">{user.name}</p>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
          <button className="icon-btn" title="Sair" onClick={signOut}><LogOut size={16} /></button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-[#f4f6fb]/90 backdrop-blur safe-top">
          <div className="flex items-center justify-between gap-2 px-4 md:px-8 h-14 md:h-16 max-w-6xl w-full mx-auto">
            <span className="font-bold md:text-lg truncate">{title}</span>
            <div className="flex items-center gap-1">
              {showMonth && <MonthPicker compact />}
              <button className="icon-btn" title={settings.hideBalance ? 'Mostrar valores' : 'Ocultar valores'} onClick={() => saveSettings({ hideBalance: !settings.hideBalance })}>
                {settings.hideBalance ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          {settings.travel?.active && (
            <div className="bg-amber-100 text-amber-800 text-xs font-semibold text-center py-1 flex items-center justify-center gap-1">
              <Plane size={12} /> Modo viagem: {settings.travel.name} ({settings.travel.currency})
            </div>
          )}
        </header>

        <main className="flex-1 px-4 md:px-8 pt-2 pb-28 md:pb-10 max-w-6xl w-full mx-auto">{children}</main>
      </div>

      {/* Bottom nav mobile */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-100 safe-bottom">
        <div className="grid grid-cols-5 h-16 items-center">
          <BottomLink to="/" icon={Home} label="Início" />
          <BottomLink to="/transacoes" icon={ArrowLeftRight} label="Transações" />
          <div className="grid place-items-center">
            <button aria-label="Novo lançamento" onClick={() => setPlusOpen(true)} className="w-14 h-14 -mt-6 rounded-full bg-brand-600 text-white grid place-items-center shadow-lg shadow-brand-600/40 cursor-pointer">
              <Plus size={28} />
            </button>
          </div>
          <BottomLink to="/planejamento" icon={PiggyBank} label="Planejamento" />
          <BottomLink to="/mais" icon={LayoutGrid} label="Mais" />
        </div>
      </nav>

      {plusOpen && <PlusMenu onClose={() => setPlusOpen(false)} />}
      {txModal && <TransactionForm key={JSON.stringify(txModal.initial).slice(0, 80)} />}
    </div>
  );
}

function BottomLink({ to, icon: Icon, label }: { to: string; icon: typeof Home; label: string }) {
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => cls('flex flex-col items-center gap-0.5 text-[11px] font-medium', isActive ? 'text-brand-600' : 'text-slate-400')}>
      <Icon size={22} /> {label}
    </NavLink>
  );
}

function PlusMenu({ onClose }: { onClose(): void }) {
  const { openTx, data, settings } = useStore();
  const nav = useNavigate();
  const favorites = data.transactions.filter((t) => t.favorite);
  const uniqueFav = [...new Map(favorites.map((t) => [`${t.description}|${t.amount}|${t.type}`, t])).values()].slice(0, 8);
  const go = (p: object) => { onClose(); openTx(p); };
  const items = [
    { label: 'Despesa', color: '#dc2626', emoji: '↓', p: { type: 'expense' } },
    { label: 'Receita', color: '#16a34a', emoji: '↑', p: { type: 'income' } },
    { label: 'Despesa cartão', color: '#7c3aed', emoji: '💳', p: { _card: true } },
    { label: 'Transferência', color: '#1d4ed8', emoji: '⇄', p: { type: 'transfer' } },
  ];
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end md:items-center justify-center" onClick={onClose}>
      <div className="bg-white w-full md:max-w-md rounded-t-3xl md:rounded-2xl p-5 safe-bottom" onClick={(e) => e.stopPropagation()}>
        <div className="grid grid-cols-4 gap-3">
          {items.map((it) => (
            <button key={it.label} onClick={() => go(it.p)} className="flex flex-col items-center gap-2 cursor-pointer">
              <span className="w-14 h-14 rounded-full grid place-items-center text-xl text-white font-bold" style={{ background: it.color }}>{it.emoji}</span>
              <span className="text-xs font-medium text-center">{it.label}</span>
            </button>
          ))}
        </div>
        {uniqueFav.length > 0 && (
          <div className="mt-5">
            <p className="label flex items-center gap-1"><Star size={12} /> Favoritos</p>
            <div className="flex flex-wrap gap-2">
              {uniqueFav.map((t) => (
                <button key={t.id} className="chip" onClick={() => go({ ...t, id: undefined, date: undefined, paid: undefined, favorite: false, recurrence_id: null, installment_group: null, installment_number: null, installment_total: null, attachments: [], invoice_month: null })}>
                  {txLabel(t)} · {fmtMoney(t.amount, settings.currency)}
                </button>
              ))}
            </div>
          </div>
        )}
        <button className="btn btn-ghost w-full mt-4 md:hidden" onClick={() => { onClose(); nav('/configuracoes#importar'); }}>Importar extrato (OFX/CSV)</button>
      </div>
    </div>
  );
}
