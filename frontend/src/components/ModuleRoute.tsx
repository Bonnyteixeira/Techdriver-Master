import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { isModuleRouteAuthorized } from "../lib/moduleRouteAccess";

// GATE 7 FINAL HARDENING — Central de Atendimento (A-M4, fechamento definitivo).
// Até aqui a única barreira de UI era `useVisibilidadeModulos` escondendo o
// link da Sidebar — a rota em si carregava normalmente pra quem digitasse a
// URL direto, desse refresh numa aba já aberta ou usasse um deep link/favorito:
// a tela montava, disparava as chamadas à API e só então o backend (403 do
// `ModuleAccessGuard`) barrava — nenhum bypass de dado, mas UX ruim e uma tela
// vazia/quebrada em vez de um redirecionamento limpo. A checagem em si (fail
// closed, mesmas 3 camadas do guard real) vive em `lib/moduleRouteAccess.ts`.
interface Props {
  moduleId: string;
  allowedRoles: string[];
  children: React.ReactNode;
}

export default function ModuleRoute({ moduleId, allowedRoles, children }: Props) {
  const { user } = useAuth();
  const location = useLocation();

  if (!isModuleRouteAuthorized(user, moduleId, allowedRoles)) {
    return <Navigate to="/dashboard-corporativo" replace state={{ acessoNegadoModulo: moduleId, from: location.pathname }} />;
  }

  return <>{children}</>;
}
