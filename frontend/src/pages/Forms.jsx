import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, Globe, Eye } from 'lucide-react';
import { api } from '../api';
import Layout from '../components/Layout';

export default function Forms({ user }) {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    try {
      const data = await api('/api/forms');
      setForms(data.forms || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleDelete(id) {
    if (!confirm('Delete this form and its submissions?')) return;
    await api(`/api/forms/${id}`, { method: 'DELETE' });
    setForms((prev) => prev.filter((f) => f.id !== id));
  }

  async function handlePublish(id) {
    const data = await api(`/api/forms/${id}/publish`, { method: 'POST' });
    setForms((prev) => prev.map((f) => (f.id === id ? { ...f, ...data.form } : f)));
  }

  return (
    <Layout user={user}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Forms</h1>
          <p className="mt-1 text-sm text-slate-500">Create forms, publish them, and collect submissions.</p>
        </div>
        <Link to="/forms/new" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          <Plus size={16} /> New form
        </Link>
      </div>

      {error && <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="px-5 py-8 text-sm text-slate-500">Loading...</div>
        ) : forms.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm text-slate-500">No forms yet.</p>
            <Link to="/forms/new" className="mt-3 inline-flex text-sm font-medium text-indigo-600">Create your first form</Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {forms.map((form) => (
              <div key={form.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Link to={`/forms/${form.id}/submissions`} className="font-medium text-slate-900 hover:text-indigo-600">{form.title}</Link>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${form.is_published ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                      {form.is_published ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{form.submission_count || 0} submissions</p>
                  {form.is_published && (
                    <a className="mt-1 block text-xs text-indigo-600 hover:underline" href={`/f/${form.slug}`} target="_blank" rel="noreferrer">
                      /f/{form.slug}
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {!form.is_published && (
                    <button onClick={() => handlePublish(form.id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                      <Globe size={14} /> Publish
                    </button>
                  )}
                  <Link to={`/forms/${form.id}/submissions`} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                    <Eye size={14} /> Submissions
                  </Link>
                  <button onClick={() => handleDelete(form.id)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50">
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
