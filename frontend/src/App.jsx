export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-sm font-medium text-indigo-600">FormFlow</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">
          Frontend setup is ready
        </h1>
        <p className="mt-4 text-slate-600">
          Next we will build the real pages: login, dashboard, forms, public form,
          and submissions.
        </p>
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Health check target</p>
          <p className="mt-1 font-mono text-sm">/api/health (proxied to Flask :5000)</p>
        </div>
      </div>
    </div>
  )
}
