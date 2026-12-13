import { useCallback, useEffect, useState } from 'react';
import { Home, Landmark, LayoutDashboard, LogOut, Settings, ShoppingBag, Sprout, Users } from 'lucide-react';
import { api } from './api';
import AuthView from './components/AuthView';
import ShareListModal from './components/ShareListModal';
import DashboardView from './components/DashboardView';
import FixedLoansView from './components/FixedLoansView';
import ExpensesView from './components/ExpensesView';
import SettingsView from './components/SettingsView';

const TABS = [
  { id: 'dashboard', label: 'Resumen', icon: LayoutDashboard },
  { id: 'fixed', label: 'Fijos y Cuotas', icon: Landmark },
  { id: 'expenses', label: 'Compras', icon: ShoppingBag },
  { id: 'settings', label: 'Ingresos', icon: Settings }
];

function styleForKind(kind) {
  if (kind === 'invernadero') {
    return {
      icon: Sprout,
      accent: '#0D9488',
      gradient: 'linear-gradient(145deg, #0D9488 0%, #10B981 100%)',
      subtitle: 'Gastos de cultivo'
    };
  }
  return {
    icon: Home,
    accent: '#0A66C2',
    gradient: 'linear-gradient(145deg, #0A66C2 0%, #2563EB 100%)',
    subtitle: 'Gastos del hogar'
  };
}

export default function App() {
  const [user, setUser] = useState(null);
  const [lists, setLists] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [activeListId, setActiveListId] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showShare, setShowShare] = useState(false);

  const [tab, setTab] = useState('dashboard');
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [summary, setSummary] = useState(null);
  const [fixedExpenses, setFixedExpenses] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [incomes, setIncomes] = useState([]);
  const [error, setError] = useState('');

  const applyAuthData = useCallback((data) => {
    setUser(data.user);
    setLists(data.lists || []);
    setInvitations(data.invitations || []);
    setActiveListId((prev) => {
      if (prev && (data.lists || []).some((l) => l.id === prev)) return prev;
      return data.lists?.[0]?.id ?? null;
    });
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const me = await api.me();
      applyAuthData(me);
    } catch {
      setUser(null);
    } finally {
      setAuthChecked(true);
    }
  }, [applyAuthData]);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const loadAll = useCallback(async () => {
    if (!user || !activeListId) return;
    try {
      setError('');
      const [sum, fix, exp, inc] = await Promise.all([
        api.getSummary(month, activeListId),
        api.getFixedExpenses(activeListId),
        api.getExpenses(month, activeListId),
        api.getIncomes(month, activeListId)
      ]);
      setSummary(sum);
      setFixedExpenses(fix);
      setExpenses(exp);
      setIncomes(inc);
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
      } else {
        setError(err.message || 'No se pudo conectar con la API local');
      }
    }
  }, [user, activeListId, month]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setLists([]);
    setActiveListId(null);
  };

  const handleDeleteAccount = async () => {
    await api.deleteAccount();
    setUser(null);
    setLists([]);
    setActiveListId(null);
  };

  const handleAcceptInvite = async (id) => {
    await api.acceptInvitation(id);
    await refreshAuth();
  };

  if (window.location.pathname !== '/') {
    return (
      <div className="min-h-screen bg-[#F2F4F8] flex items-center justify-center p-4">
        <div className="soft-card max-w-md w-full p-7 text-center space-y-4">
          <div className="text-4xl font-bold text-[#0A66C2]">404</div>
          <h1 className="text-lg font-bold text-[#0F172A]">Página no encontrada</h1>
          <p className="text-sm text-[#64748B]">La ruta que buscas no existe en CasaGastos.</p>
          <a
            href="/"
            className="inline-block px-5 py-2.5 rounded-2xl text-white text-sm font-semibold"
            style={{ background: 'linear-gradient(145deg, #0A66C2 0%, #2563EB 100%)' }}
          >
            Volver al inicio
          </a>
        </div>
      </div>
    );
  }

  if (!authChecked) {
    return <div className="min-h-screen bg-[#F2F4F8] flex items-center justify-center text-sm text-[#64748B]">Cargando...</div>;
  }

  if (!user) {
    return <AuthView onAuthSuccess={(data) => applyAuthData(data)} />;
  }

  const formatListLabel = (l) => {
    if (!l) return 'Casa';
    return l.owner_id === user.id ? l.name : `${l.name} (de ${l.owner_name || 'invitado'})`;
  };

  const activeList = lists.find((l) => l.id === activeListId) || lists[0];
  const activeStyle = styleForKind(activeList?.kind);
  const activeScope = {
    label: formatListLabel(activeList),
    accent: activeStyle.accent,
    gradient: activeStyle.gradient,
    subtitle: activeStyle.subtitle,
    icon: activeStyle.icon
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row pb-24 md:pb-0 bg-[#F2F4F8] overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 bg-white/90 backdrop-blur-md p-5 shrink-0 shadow-[4px_0_24px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-10 h-10 rounded-2xl text-white flex items-center justify-center shadow-sm"
            style={{ background: activeScope.gradient }}
          >
            <activeScope.icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-base leading-tight text-[#0F172A] truncate">{activeScope.label}</h1>
            <p className="text-xs text-[#64748B] truncate">{user.name}</p>
          </div>
        </div>

        {/* Shared Lists Switcher */}
        <div className="space-y-1.5 mb-4">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Tus listas</label>
          <select
            value={activeListId || ''}
            onChange={(e) => setActiveListId(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm font-semibold text-[#0F172A]"
          >
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {formatListLabel(l)} ({l.members?.length || 1})
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowShare(true)}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-2xl bg-[#F2F4F8] hover:bg-[#E2E8F0] text-xs font-semibold text-[#0F172A] cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" style={{ color: activeScope.accent }} />
            Compartir / Invitar
          </button>
        </div>

        <nav className="space-y-1 flex-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition cursor-pointer ${
                  active ? 'bg-[#F2F4F8] text-[#0F172A]' : 'text-[#64748B] hover:bg-[#F8FAFC]'
                }`}
                style={active ? { color: activeScope.accent } : undefined}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[#F1F5F9] space-y-3">
          <div>
            <label className="block text-xs text-[#64748B] mb-1 font-medium">Mes activo</label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-2xl bg-[#F2F4F8] text-sm font-medium text-[#0F172A]"
            />
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-2xl text-xs font-semibold text-[#64748B] hover:text-[#EF4444] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
        {/* Mobile Header */}
        <div className="flex md:hidden flex-wrap items-center justify-between gap-2 mb-4">
          <select
            value={activeListId || ''}
            onChange={(e) => setActiveListId(Number(e.target.value))}
            className="min-w-0 flex-1 max-w-[160px] px-3 py-2 rounded-2xl bg-white shadow-sm text-xs font-bold text-[#0F172A] truncate"
          >
            {lists.map((l) => (
              <option key={l.id} value={l.id}>{formatListLabel(l)}</option>
            ))}
          </select>
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => setShowShare(true)} className="p-2 rounded-2xl bg-white shadow-sm text-[#0F172A]" aria-label="Compartir">
              <Users className="w-4 h-4" style={{ color: activeScope.accent }} />
            </button>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-[126px] px-2 py-1.5 rounded-2xl bg-white shadow-sm text-xs font-medium"
            />
            <button onClick={handleLogout} className="p-2 rounded-2xl bg-white shadow-sm text-[#64748B]" aria-label="Cerrar sesión">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Pending Invitations Banner */}
        {invitations.length > 0 && (
          <div className="mb-4 soft-card p-4 flex flex-wrap items-center justify-between gap-3 bg-blue-50/80">
            <div className="text-sm text-[#0F172A]">
              <strong>{invitations[0].invited_by_name}</strong> te ha invitado a la lista <strong>{invitations[0].list_name}</strong>.
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleAcceptInvite(invitations[0].id)}
                className="px-3.5 py-1.5 rounded-xl bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
              >
                Aceptar
              </button>
              <button
                onClick={() => api.declineInvitation(invitations[0].id).then(refreshAuth)}
                className="px-3 py-1.5 rounded-xl bg-white text-xs font-semibold text-[#64748B] cursor-pointer"
              >
                Rechazar
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3.5 rounded-2xl bg-red-50 text-sm text-[#EF4444]">
            {error}
          </div>
        )}

        {tab === 'dashboard' && (
          <DashboardView
            summary={summary}
            fixedExpenses={fixedExpenses}
            expenses={expenses}
            activeScope={activeScope}
            month={month}
            onNavigate={setTab}
          />
        )}
        {tab === 'fixed' && (
          <FixedLoansView fixedExpenses={fixedExpenses} listId={activeListId} accent={activeScope.accent} onRefresh={loadAll} />
        )}
        {tab === 'expenses' && (
          <ExpensesView expenses={expenses} month={month} listId={activeListId} accent={activeScope.accent} onRefresh={loadAll} />
        )}
        {tab === 'settings' && (
          <SettingsView
            incomes={incomes}
            month={month}
            listId={activeListId}
            accent={activeScope.accent}
            onRefresh={loadAll}
            onDeleteAccount={handleDeleteAccount}
          />
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(15,23,42,0.05)] flex justify-around py-2 z-40">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold"
              style={{ color: active ? activeScope.accent : '#64748B' }}
            >
              <Icon className="w-5 h-5" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {showShare && (
        <ShareListModal
          activeList={activeList}
          lists={lists}
          currentUserId={user.id}
          onClose={() => setShowShare(false)}
          onRefreshAuth={refreshAuth}
        />
      )}
    </div>
  );
}
