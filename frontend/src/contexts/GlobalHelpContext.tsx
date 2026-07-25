import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { helpContentService, HelpContent } from "../services/help-content.service";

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
  const [loading, setLoading] = useState(false);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) {
      setPorCodigo(new Map());
      return;
    }
    let cancelado = false;
    setLoading(true);
    helpContentService
      .list({ status: "ATIVO" })
      .then((itens) => {
        if (cancelado) return;
        setPorCodigo(new Map(itens.map((h) => [h.codigo, h])));
      })
      .catch(() => {
        if (!cancelado) setPorCodigo(new Map());
      })
      .finally(() => {
        if (!cancelado) setLoading(false);
      });
    return () => {
      cancelado = true;
    };
  }, [isAuthenticated, versao]);

  const value = useMemo<GlobalHelpContextValue>(
    () => ({
      loading,
      getHelp: (codigo: string) => porCodigo.get(codigo),
      reload: () => setVersao((v) => v + 1),
    }),
    [loading, porCodigo],
  );

  return <GlobalHelpContext.Provider value={value}>{children}</GlobalHelpContext.Provider>;
}

export function useGlobalHelp(): GlobalHelpContextValue {
  const ctx = useContext(GlobalHelpContext);
  if (!ctx) throw new Error("useGlobalHelp must be used within a GlobalHelpProvider");
  return ctx;
}
