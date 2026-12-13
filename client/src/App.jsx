import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { useAuth, homeFor } from './context/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/customer/Dashboard';
import Accounts from './pages/customer/Accounts';
import Transfer from './pages/customer/Transfer';
import Spending from './pages/customer/Spending';
import Savings from './pages/customer/Savings';
import Cards from './pages/customer/Cards';
import Beneficiaries from './pages/customer/Beneficiaries';
import Loans from './pages/customer/Loans';
import Zakat from './pages/customer/Zakat';
import Profile from './pages/customer/Profile';
import Customers from './pages/teller/Customers';
import RegisterCustomer from './pages/teller/RegisterCustomer';
import OpenAccount from './pages/teller/OpenAccount';
import CashCounter from './pages/teller/CashCounter';
import AdminDashboard from './pages/admin/Dashboard';
import FraudQueue from './pages/admin/FraudQueue';
import LoanPortfolio from './pages/admin/LoanPortfolio';
import AuditLog from './pages/admin/AuditLog';
import ZakatRun from './pages/admin/ZakatRun';
import CreditRatings from './pages/admin/CreditRatings';
import Users from './pages/admin/Users';

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={homeFor(user.role)} replace /> : <Login />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route element={<ProtectedRoute roles={['CUSTOMER']} />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/transfer" element={<Transfer />} />
            <Route path="/spending" element={<Spending />} />
            <Route path="/savings" element={<Savings />} />
            <Route path="/cards" element={<Cards />} />
            <Route path="/beneficiaries" element={<Beneficiaries />} />
            <Route path="/loans" element={<Loans />} />
            <Route path="/zakat" element={<Zakat />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
          <Route element={<ProtectedRoute roles={['TELLER', 'ADMIN']} />}>
            <Route path="/teller/customers" element={<Customers />} />
            <Route path="/teller/register" element={<RegisterCustomer />} />
            <Route path="/teller/open-account" element={<OpenAccount />} />
            <Route path="/teller/cash" element={<CashCounter />} />
          </Route>
          <Route element={<ProtectedRoute roles={['ADMIN']} />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/fraud" element={<FraudQueue />} />
            <Route path="/admin/loans" element={<LoanPortfolio />} />
            <Route path="/admin/audit" element={<AuditLog />} />
            <Route path="/admin/zakat" element={<ZakatRun />} />
            <Route path="/admin/ratings" element={<CreditRatings />} />
            <Route path="/admin/users" element={<Users />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={user ? homeFor(user.role) : '/login'} replace />} />
    </Routes>
  );
}
