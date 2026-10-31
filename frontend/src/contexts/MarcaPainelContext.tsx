import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { brandingService, Branding } from "../services/branding.service";
import { aplicarTemaMarca, removerTemaMarca } from "../lib/temaMarca";

/**
 * Marca do Painel (White Label): quando o usuário pertence a uma operação
 * WHITE_LABEL que ativou "Aplicar a marca também no painel" (Minha Marca), o
 * Painel assume o logo, o nome e as cores do cliente. Qualquer outro usuário
 * (Matriz, franquia, unidade própria) vê a marca TechDriver de sempre.
 */
interface MarcaPainelValue {
  /** Marca ativa no painel, ou null = marca da rede (TechDriver). */
  marca: Branding | null;
  /** Relê a marca (ex.: depois de salvar na Minha Marca). */
  recarregar: () => void;
}

const MarcaPainelContext = createContext<MarcaPainelValue>({ marca: null, recarregar: () => undefined });

const TITULO_PADRAO = typeof document !== "undefined" ? document.title : "TechDriver";

export function MarcaPainelProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [marca, setMarca] = useState<Branding | null>(null);
  const [versao, setVersao] = useState(0);
  const elegivel = !!user?.tenantId && user?.tenantType === "WHITE_LABEL";

  useEffect(() => {
    let ativo = true;
    const carregar = elegivel
      ? brandingService.getOwn().then((b) => (b.whiteLabel && b.painelUsaMarca ? b : null)).catch(() => null)
      : Promise.resolve(null);
    void carregar.then((b) => { if (ativo) setMarca(b); });
    return () => { ativo = false; };
  }, [elegivel, user?.tenantId, versao]);

  // Tema + título da aba seguem a marca ativa; voltam ao padrão ao sair/desativar.
  useEffect(() => {
    if (!marca) { removerTemaMarca(); document.title = TITULO_PADRAO; return; }
    aplicarTemaMarca(marca.primaryColor);
    document.title = `${marca.appName || marca.tenantName} — Painel`;
    return () => { removerTemaMarca(); document.title = TITULO_PADRAO; };
  }, [marca]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  return <MarcaPainelContext.Provider value={{ marca, recarregar }}>{children}</MarcaPainelContext.Provider>;
}

export const useMarcaPainel = () => useContext(MarcaPainelContext);
