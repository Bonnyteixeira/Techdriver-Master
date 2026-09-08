import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { listarTenants, Tenant } from "../services/tenants.service";
import { ADMIN_ROLES } from "../hooks/useVisibilidadeModulos";

// Componente global "Visualização da Rede" — permite que usuários da Matriz
// alternem entre "Toda a Rede" e uma franquia específica, em qualquer módulo
// operacional, sem recarregar a página. Franqueados nunca veem o seletor:
// o tenantId da própria franquia é aplicado automaticamente.

const STORAGE_KEY = "techdriver-rede-visao-franquia";
// Antes tinha uma lista própria (MASTER_ADMIN/SUPER_ADMIN/AUDITOR_ADMIN) que
// nunca incluiu FINANCIAL_ADMIN/SUPPORT_ADMIN — os dois também são papéis
// Matriz reais (backend/src/roles/roles.enum.ts ADMIN_ROLES) e ficavam sem o
// seletor de rede em todo módulo que usa RedeVisaoBar. Reusa a mesma fonte
// canônica da Sidebar (useVisibilidadeModulos) pra nunca mais dessincronizar.
const MASTER_ROLES = ADMIN_ROLES;

interface RedeVisaoContextValue {
  isMaster: boolean;
  tenants: Tenant[];
  tenantsLoading: boolean;
  franquiaId: string;
  setFranquiaId: (id: string) => void;
  /** tenantId efetivo para filtrar consultas — undefined = toda a rede (só para Matriz) */
  tenantId: string | undefined;
  franquiaSelecionadaNome: string | null;
}

const RedeVisaoContext = createContext<RedeVisaoContextValue | null>(null);

export function RedeVisaoProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const isMaster = !!user?.role && MASTER_ROLES.includes(user.role);

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantsLoading, setTenantsLoading] = useState(false);
  const [franquiaId, setFranquiaIdState] = useState<string>(() => localStorage.getItem(STORAGE_KEY) ?? "");

  useEffect(() => {
    if (!isMaster) return;
    setTenantsLoading(true);
    listarTenants()
      .then(setTenants)
      .catch(() => setTenants([]))
      .finally(() => setTenantsLoading(false));
  }, [isMaster]);

  const setFranquiaId = (id: string) => {
    setFranquiaIdState(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const tenantId = isMaster ? (franquiaId || undefined) : (user?.tenantId ?? undefined);

  const franquiaSelecionadaNome = useMemo(() => {
    if (!isMaster) return null;
    if (!franquiaId) return null;
    return tenants.find((t) => t.id === franquiaId)?.name ?? null;
  }, [isMaster, franquiaId, tenants]);

  const value: RedeVisaoContextValue = {
    isMaster, tenants, tenantsLoading, franquiaId, setFranquiaId, tenantId, franquiaSelecionadaNome,
  };

  return <RedeVisaoContext.Provider value={value}>{children}</RedeVisaoContext.Provider>;
}

export function useRedeVisao(): RedeVisaoContextValue {
  const ctx = useContext(RedeVisaoContext);
  if (!ctx) throw new Error("useRedeVisao must be used within a RedeVisaoProvider");
  return ctx;
}
