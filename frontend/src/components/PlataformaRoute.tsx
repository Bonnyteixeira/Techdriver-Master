import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { usePlataformaAcesso } from "../hooks/useVisibilidadeModulos";

/** Guarda das rotas de Plataforma & Integrações: a Matriz abre todas; uma
 *  franquia só as abas do escopo dela que o wizard liberou. */
const PlataformaRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const acesso = usePlataformaAcesso();
  const { pathname } = useLocation();
  const rota = pathname.replace(/\/+$/, "");
  if (acesso.todas || acesso.abasLiberadas.includes(rota)) return <>{children}</>;
  return <Navigate to={acesso.rotaInicial} replace />;
};

export default PlataformaRoute;
