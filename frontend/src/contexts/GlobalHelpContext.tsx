import React, { createContext, useContext, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { helpContentService, HelpContent } from "../services/help-content.service";
import { useCarregamento } from "../hooks/useCarregamento";

// TGHS — TechDriver Global Help System. Busca TODO o conteúdo ATIVO uma única
// vez por sessão (não por tooltip) e mantém em memória — é exatamente o que a
// seção de Performance do prompt pede ("não gerar consultas desnecessárias",
// "carregado de forma instantânea"): cada <GlobalHelp helpKey="..."/> depois
// disso é só uma leitura de Map, sem nenhuma chamada de rede adicional.

interface GlobalHelpContextValue {
  loading: boolean;
  getHelp: (codigo: string) => HelpContent | undefined;
  reload: () => void;
}

const GlobalHelpContext = createContext<GlobalHelpContextValue | null>(null);

export function GlobalHelpProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [porCodigo, setPorCodigo] = useState<Map<string, HelpContent>>(new Map());
  const carregamento = useCarregamento((ativo) => {
    if (!isAuthenticated) {
      setPorCodigo(new Map());
      return;
    }
    return helpContentService
      .list({ status: "ATIVO" })
      .then((itens) => {
        if (ativo()) setPorCodigo(new Map(itens.map((h) => [h.codigo, h])));
      })
      .catch(() => {
        if (ativo()) setPorCodigo(new Map());
      });
  }, [isAuthenticated]);
  // Deslogado não há o que buscar — nunca "carregando".
  const loading = isAuthenticated && carregamento.loading;
  const { recarregar } = carregamento;

  const value = useMemo<GlobalHelpContextValue>(
    () => ({
      loading,
      getHelp: (codigo: string) => porCodigo.get(codigo),
      reload: () => { void recarregar(); },
    }),
    [loading, porCodigo, recarregar],
  );

  return <GlobalHelpContext.Provider value={value}>{children}</GlobalHelpContext.Provider>;
}

export function useGlobalHelp(): GlobalHelpContextValue {
  const ctx = useContext(GlobalHelpContext);
  if (!ctx) throw new Error("useGlobalHelp must be used within a GlobalHelpProvider");
  return ctx;
}
