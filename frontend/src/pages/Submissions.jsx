import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { api } from '../api';
import Layout from '../components/Layout';

export default function Submissions({ user }) {
  const { formId } = useParams();
  const [form, setForm] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const data = await api(`/api/forms/${formId}/submissions`);
      setForm(data.form);
      setSubmissions(data.submissions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [formId]);

  async function openSubmission(id) {
    const data = await api(`/api/submissions/${id}`);
    setSelected(data.submission);
  }

  async function handleDelete(id) {
    if (!confirm('Delete this submission?')) return;
    await api(`/api/submissions/${id}`, { method: 'DELETE' });
    setSubmissions((prev) => prev.filter((s) => s.id !== id));
    if (selected?.id === id) setSelected(null);
  }

  return (
    <Layout user={user}>
      <Link to="/forms" className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"><ArrowLeft size={16} /> Back to forms</Link>
      <div className="mt-3">
        <h1 className="text-2xl font-semibold text-slate-900">{form?.title || 'Submissions'}</h1>
        <p className="mt-1 text-sm text-slate-500">View responses for this form.</p>
      </div>

      {error && <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Responses</h2>
          </div>
          {loading ? (
            <div className="px-5 py-8 text-sm text-slate-500">Loading...</div>
          ) : submissions.length === 0 ? (
            <div className="px-5 py-10 text-sm text-slate-500">No submissions yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {submissions.map((sub) => (
                <button key={sub.id} onClick={() => openSubmission(sub.id)} className={`flex w-full items-center justify-between px-5 py-4 text-left hover:bg-slate-50 ${selected?.id === sub.id ? 'bg-indigo-50/50' : ''}`}>
                  <div>
                    <p className="text-sm font-medium text-slate-900">Submission #{sub.id}</p>
                    <p className="text-xs text-slate-500">{new Date(sub.submitted_at).toLocaleString()}</p>
                  </div>
                  <span className="text-xs text-indigo-600">View</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Submission details</h2>
          </div>
          {!selected ? (
            <div className="px-5 py-10 text-sm text-slate-500">Select a submission to view its answers.</div>
          ) : (
            <div className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Submitted {new Date(selected.submitted_at).toLocaleString()}</p>
                <button onClick={() => handleDelete(selected.id)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50">
                  <Trash2 size={14} /> Delete
                </button>
              </div>
              <div className="mt-4 space-y-4">
                {(selected.answers || []).map((a) => (
                  <div key={a.id} className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{a.label || `Field ${a.field_id}`}</p>
                    <p className="mt-1 text-sm text-slate-900 whitespace-pre-wrap">{a.value || <span className="text-slate-400">No answer</span>}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
