import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FileText, LogOut, PlusSquare } from 'lucide-react';
import { clearToken } from '../api';

const navClass = ({ isActive }) =>
  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

export default function Layout({ user, children }) {
  const navigate = useNavigate();

  function logout() {
    clearToken();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        <aside className="hidden w-64 shrink-0 md:block">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <Link to="/" className="block px-2 py-2">
              <div className="text-lg font-semibold tracking-tight text-slate-900">FormFlow</div>
              <div className="text-xs text-slate-500">Simple forms, real submissions</div>
            </Link>
            <nav className="mt-6 space-y-1">
              <NavLink to="/" end className={navClass}><LayoutDashboard size={16} />Dashboard</NavLink>
              <NavLink to="/forms" className={navClass}><FileText size={16} />Forms</NavLink>
              <NavLink to="/forms/new" className={navClass}><PlusSquare size={16} />Create form</NavLink>
            </nav>
            <div className="mt-8 border-t border-slate-100 pt-4">
              <div className="px-2 text-sm font-medium text-slate-900">{user?.name}</div>
              <div className="px-2 text-xs text-slate-500">{user?.email}</div>
              <button onClick={logout} className="mt-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
                <LogOut size={16} /> Log out
              </button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm md:hidden">
            <Link to="/" className="font-semibold text-slate-900">FormFlow</Link>
            <button onClick={logout} className="text-sm text-slate-600">Log out</button>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
