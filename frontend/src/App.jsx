import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { api, getToken } from './api';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Forms from './pages/Forms';
import CreateForm from './pages/CreateForm';
import PublicForm from './pages/PublicForm';
import Submissions from './pages/Submissions';

function ProtectedRoute({ user, loading, children }) {
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api('/api/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login onAuth={setUser} />} />
        <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register onAuth={setUser} />} />
        <Route path="/f/:slug" element={<PublicForm />} />

        <Route path="/" element={<ProtectedRoute user={user} loading={loading}><Dashboard user={user} /></ProtectedRoute>} />
        <Route path="/forms" element={<ProtectedRoute user={user} loading={loading}><Forms user={user} /></ProtectedRoute>} />
        <Route path="/forms/new" element={<ProtectedRoute user={user} loading={loading}><CreateForm user={user} /></ProtectedRoute>} />
        <Route path="/forms/:formId/submissions" element={<ProtectedRoute user={user} loading={loading}><Submissions user={user} /></ProtectedRoute>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
