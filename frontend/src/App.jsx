import { Navigate, Route, Routes } from 'react-router-dom';
import Home from './pages/Home.jsx';
import Exam from './pages/Exam.jsx';
import Result from './pages/Result.jsx';
import AdminLogin from './pages/admin/AdminLogin.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import Overview from './pages/admin/Overview.jsx';
import Exams from './pages/admin/Exams.jsx';
import Users from './pages/admin/Users.jsx';
import Tokens from './pages/admin/Tokens.jsx';
import Results from './pages/admin/Results.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/exam" element={<Exam />} />
      <Route path="/result" element={<Result />} />
      <Route path="/login-as-admin" element={<AdminLogin />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Overview />} />
        <Route path="exams" element={<Exams />} />
        <Route path="users" element={<Users />} />
        <Route path="tokens" element={<Tokens />} />
        <Route path="results" element={<Results />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
