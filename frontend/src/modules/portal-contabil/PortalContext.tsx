import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { FranquiaPortal, portalContabilService } from "../../services/portal-contabil.service";

// GATE 7.2 · §7/§22/§83 — o contexto do Portal Contábil.
// A franquia selecionada e o período são conveniência de NAVEGAÇÃO. A seleção
// mora em sessionStorage (limpa no logout), NUNCA é fonte de autoridade: o
// backend revalida tenant→relação→grant→permissão a cada request. Trocar de
// franquia limpa tudo e recarrega.
interface PortalCtx {
  franquias: FranquiaPortal[];
  carregando: boolean;
  erro: string | null;
  atual: FranquiaPortal | null;
  ano: number;
  mes: number;
  selecionarFranquia: (tenantId: string | null) => void;
  setPeriodo: (ano: number, mes: number) => void;
  recarregar: () => void;
  pode: (modulo: string, acao: string) => boolean;
}

const Ctx = createContext<PortalCtx | null>(null);
const KEY_SEL = "portal-contabil.franquia";
const KEY_PER = "portal-contabil.periodo";

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [franquias, setFranquias] = useState<FranquiaPortal[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [selId, setSelId] = useState<string | null>(() => {
    try { return sessionStorage.getItem(KEY_SEL); } catch { return null; }
  });
  const [[ano, mes], setPer] = useState<[number, number]>(() => {
    try {
      const raw = sessionStorage.getItem(KEY_PER);
      if (raw) { const p = JSON.parse(raw); if (p?.ano && p?.mes) return [p.ano, p.mes]; }
    } catch { /* ignore */ }
    const d = new Date();
    return [d.getFullYear(), d.getMonth() === 0 ? 12 : d.getMonth()];
  });

  const carregar = () => {
    setCarregando(true); setErro(null);
    portalContabilService.minhasFranquias()
      .then((fs) => {
        setFranquias(fs);
        // se a seleção salva não está mais autorizada, limpa
        setSelId((cur) => (cur && fs.some((f) => f.tenantId === cur) ? cur : fs[0]?.tenantId ?? null));
      })
      .catch((e) => setErro(e?.response?.data?.message ?? "Falha ao carregar suas franquias."))
      .finally(() => setCarregando(false));
  };
  useEffect(carregar, []);

  const selecionarFranquia = (tenantId: string | null) => {
    setSelId(tenantId);
    try {
      if (tenantId) sessionStorage.setItem(KEY_SEL, tenantId);
      else sessionStorage.removeItem(KEY_SEL);
    } catch { /* ignore */ }
  };
  const setPeriodo = (a: number, m: number) => {
    setPer([a, m]);
    try { sessionStorage.setItem(KEY_PER, JSON.stringify({ ano: a, mes: m })); } catch { /* ignore */ }
  };

  const atual = useMemo(() => franquias.find((f) => f.tenantId === selId) ?? null, [franquias, selId]);
  const pode = (modulo: string, acao: string) => atual?.permissoes?.[modulo]?.[acao] === true;

  const value: PortalCtx = { franquias, carregando, erro, atual, ano, mes, selecionarFranquia, setPeriodo, recarregar: carregar, pode };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export function usePortal(): PortalCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePortal fora do PortalProvider");
  return v;
}
