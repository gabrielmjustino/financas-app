import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, StoreProvider, useAuth, useStore } from './store';
import Layout from './components/Layout';
import Login, { NewPassword } from './pages/Login';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Accounts from './pages/Accounts';
import Cards from './pages/Cards';
import CardDetail from './pages/CardDetail';
import Planning from './pages/Planning';
import Reports from './pages/Reports';
import Goals from './pages/Goals';
import Categories from './pages/Categories';
import TagsPage from './pages/Tags';
import SettingsPage from './pages/Settings';
import More from './pages/More';

function Spinner() {
  return (
    <div className="min-h-dvh grid place-items-center">
      <div className="w-10 h-10 border-4 border-brand-100 border-t-brand-600 rounded-full animate-spin" />
    </div>
  );
}

function Shell() {
  const { loaded } = useStore();
  if (!loaded) return <Spinner />;
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/transacoes" element={<Transactions />} />
        <Route path="/contas" element={<Accounts />} />
        <Route path="/cartoes" element={<Cards />} />
        <Route path="/cartoes/:id" element={<CardDetail />} />
        <Route path="/planejamento" element={<Planning />} />
        <Route path="/relatorios" element={<Reports />} />
        <Route path="/objetivos" element={<Goals />} />
        <Route path="/categorias" element={<Categories />} />
        <Route path="/tags" element={<TagsPage />} />
        <Route path="/configuracoes" element={<SettingsPage />} />
        <Route path="/mais" element={<More />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

function Gate() {
  const { user, loading, recovering } = useAuth();
  if (loading) return <Spinner />;
  if (recovering) return <NewPassword />;
  if (!user) return <Login />;
  return (
    <StoreProvider key={user.id} user={user}>
      <Shell />
    </StoreProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
