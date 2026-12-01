import { Link } from 'react-router-dom';
import { BarChart3, ChevronRight, CreditCard, FolderTree, ListOrdered, Settings, Tags, Target, Upload, Wallet } from 'lucide-react';
import { useAuth } from '../store';

const ITEMS = [
  { to: '/contas', label: 'Contas', icon: Wallet },
  { to: '/cartoes', label: 'Cartões de crédito', icon: CreditCard },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/objetivos', label: 'Objetivos', icon: Target },
  { to: '/transacoes', label: 'Transações', icon: ListOrdered },
  { to: '/categorias', label: 'Categorias', icon: FolderTree },
  { to: '/tags', label: 'Tags', icon: Tags },
  { to: '/configuracoes#importar', label: 'Importar / exportar', icon: Upload },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
];

export default function More() {
  const { user } = useAuth();
  return (
    <div className="space-y-4">
      <div className="card p-4 flex items-center gap-3">
        {user?.avatar ? <img src={user.avatar} className="w-12 h-12 rounded-full" alt="" referrerPolicy="no-referrer" /> : <div className="w-12 h-12 rounded-full bg-brand-100 grid place-items-center font-bold text-brand-700 text-lg">{user?.name[0]}</div>}
        <div className="min-w-0"><p className="font-semibold truncate">{user?.name}</p><p className="text-sm text-slate-400 truncate">{user?.email}</p></div>
      </div>
      <div className="card divide-y divide-slate-100">
        {ITEMS.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="flex items-center gap-3 px-4 h-14">
            <Icon size={20} className="text-brand-600" />
            <span className="flex-1 font-medium">{label}</span>
            <ChevronRight size={18} className="text-slate-300" />
          </Link>
        ))}
      </div>
    </div>
  );
}
