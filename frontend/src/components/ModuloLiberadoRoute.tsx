import React from "react";
import { Navigate } from "react-router-dom";
import { useRotaInicialPainel, useVisibilidadeModulos } from "../hooks/useVisibilidadeModulos";

// Rota de um módulo liberável no wizard de franquia (Tenant.enabledModules).
// Módulo não liberado → vai para a primeira tela liberada do painel. Usado no
// Dashboard Corporativo (que é também a "home" padrão de vários redirects) e
// na Gestão Operacional — antes sempre visíveis, agora decididos no wizard.
const ModuloLiberadoRoute: React.FC<{ moduleId: string; children: React.ReactNode }> = ({ moduleId, children }) => {
  const podeVer = useVisibilidadeModulos();
  const rotaInicial = useRotaInicialPainel();
  if (podeVer({ moduleId })) return <>{children}</>;
  return <Navigate to={rotaInicial} replace state={{ acessoNegadoModulo: moduleId }} />;
};

export default ModuloLiberadoRoute;
