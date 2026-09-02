import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

interface Props {
  children: React.ReactNode;
}

export default function ProtectedRoute({ children }: Props) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen w-screen flex items-center justify-center bg-[#0a0a0a]">
        <div className="w-8 h-8 border-2 border-blue-600/30 border-t-blue-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  // GATE 7.2 — o escritório de contabilidade (CONTADOR) nunca opera o Painel
  // Master (o backend já barra com 403 em quase tudo). Sua casa é o Portal Contábil.
  if (String(user?.role ?? "") === "CONTADOR") {
    return <Navigate to="/portal-contabil" replace />;
  }

  return <>{children}</>;
}
