import { Navigate, Outlet } from 'react-router-dom';
import { Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute() {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner text="Starting MedExpiry…" />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

/** Hides admin-only screens in the UI. The API enforces the same rule on the server. */
export function AdminRoute() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}
