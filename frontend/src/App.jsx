import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { useAuth } from './context/AuthContext';
import { AdminRoute, ProtectedRoute } from './routes/guards';
import AuditLogPage from './pages/admin/AuditLogPage';
import AlertsPage from './pages/alerts/AlertsPage';
import DashboardPage from './pages/alerts/DashboardPage';
import InsightsPage from './pages/alerts/InsightsPage';
import AuthPage from './pages/auth/AuthPage';
import DoctorSummaryPage from './pages/household/DoctorSummaryPage';
import FamilyPage from './pages/family/FamilyPage';
import HouseholdPage from './pages/household/HouseholdPage';
import ProfilePage from './pages/household/ProfilePage';
import InventoryPage from './pages/inventory/InventoryPage';
import MedicineDetailsPage from './pages/inventory/MedicineDetailsPage';
import MedicineFormPage from './pages/inventory/MedicineFormPage';
import CoursesPage from './pages/inventory/CoursesPage';

export default function App() {
  const { user, ready } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={ready && user ? <Navigate to="/" replace /> : <AuthPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="medicines" element={<InventoryPage />} />
          <Route path="medicines/new" element={<MedicineFormPage />} />
          <Route path="medicines/:id" element={<MedicineDetailsPage />} />
          <Route path="medicines/:id/edit" element={<MedicineFormPage />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="alerts" element={<AlertsPage />} />
          <Route path="insights" element={<InsightsPage />} />
          <Route path="household" element={<HouseholdPage />} />
          <Route path="doctor-summary" element={<DoctorSummaryPage />} />
          <Route path="family" element={<FamilyPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route element={<AdminRoute />}><Route path="activity" element={<AuditLogPage />} /></Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
