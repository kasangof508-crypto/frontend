import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, ROLES as R } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import RoleSelect from './pages/RoleSelect.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Workforce from './pages/Workforce.jsx';
import MyTasks from './pages/MyTasks.jsx';
import Production from './pages/Production.jsx';
import Payroll from './pages/Payroll.jsx';
import MyPayslips from './pages/MyPayslips.jsx';
import Livestock from './pages/Livestock.jsx';
import Machinery from './pages/Machinery.jsx';
import Structures from './pages/Structures.jsx';
import Alerts from './pages/Alerts.jsx';
import Thresholds from './pages/Thresholds.jsx';
import Reports from './pages/Reports.jsx';
import Users from './pages/Users.jsx';
import Devices from './pages/Devices.jsx';
import Audit from './pages/Audit.jsx';

export default function App() {
  const { user } = useAuth();
  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<RoleSelect />} />
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }
  const home = user.role === R.WORKER ? '/my-tasks' : '/';
  const guard = (roles, el) => (roles.includes(user.role) ? el : <Navigate to={home} replace />);
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={guard([R.ADMIN, R.VET, R.OPERATOR, R.SYSADMIN], <Dashboard />)} />
        <Route path="workforce" element={guard([R.ADMIN, R.SYSADMIN], <Workforce />)} />
        <Route path="my-tasks" element={guard([R.WORKER], <MyTasks />)} />
        <Route path="production" element={guard([R.ADMIN, R.WORKER, R.SYSADMIN], <Production />)} />
        <Route path="payroll" element={guard([R.SYSADMIN], <Payroll />)} />
        <Route path="my-payslips" element={guard([R.ADMIN, R.WORKER, R.VET, R.OPERATOR], <MyPayslips />)} />
        <Route path="livestock" element={guard([R.ADMIN, R.VET, R.SYSADMIN], <Livestock />)} />
        <Route path="machinery" element={guard([R.ADMIN, R.OPERATOR, R.SYSADMIN], <Machinery />)} />
        <Route path="structures" element={guard([R.ADMIN, R.SYSADMIN], <Structures />)} />
        <Route path="alerts" element={guard([R.ADMIN, R.VET, R.OPERATOR, R.SYSADMIN], <Alerts />)} />
        <Route path="thresholds" element={guard([R.ADMIN, R.SYSADMIN], <Thresholds />)} />
        <Route path="reports" element={guard([R.ADMIN, R.VET, R.SYSADMIN], <Reports />)} />
        <Route path="users" element={guard([R.SYSADMIN], <Users />)} />
        <Route path="devices" element={guard([R.ADMIN, R.SYSADMIN], <Devices />)} />
        <Route path="audit" element={guard([R.ADMIN, R.SYSADMIN], <Audit />)} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
  );
}
