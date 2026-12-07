import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Inbox, Plus } from 'lucide-react';
import { api } from '../api';
import Layout from '../components/Layout';

function StatCard({ label, value, icon: Icon }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><Icon size={18} /></div>
      </div>
      <p className="mt-4 text-3xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}

export default function Dashboard({ user }) {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/api/forms')
      .then((data) => setForms(data.forms || []))
      .catch(() => setForms([]))
      .finally(() => setLoading(false));
  }, []);

  const totalSubmissions = forms.reduce((sum, f) => sum + (f.submission_count || 0), 0);
  const recent = forms.slice(0, 5);

  return (
    <Layout user={user}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Overview of your forms and submissions.</p>
        </div>
        <Link to="/forms/new" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          <Plus size={16} /> New form
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Total forms" value={loading ? '—' : forms.length} icon={FileText} />
        <StatCard label="Total submissions" value={loading ? '—' : totalSubmissions} icon={Inbox} />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Recent forms</h2>
          <Link to="/forms" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">View all</Link>
        </div>
        {loading ? (
          <div className="px-5 py-8 text-sm text-slate-500">Loading...</div>
        ) : recent.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm text-slate-500">No forms yet.</p>
            <Link to="/forms/new" className="mt-3 inline-flex text-sm font-medium text-indigo-600">Create your first form</Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recent.map((form) => (
              <div key={form.id} className="flex items-center justify-between px-5 py-4">
                <div>
                  <Link to={`/forms/${form.id}/submissions`} className="font-medium text-slate-900 hover:text-indigo-600">{form.title}</Link>
                  <p className="text-xs text-slate-500">{form.submission_count || 0} submissions · {form.is_published ? 'Published' : 'Draft'}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${form.is_published ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                  {form.is_published ? 'Published' : 'Draft'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
