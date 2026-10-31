import React from "react";
import { Globe2, Building2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { CardGlow } from "./ui/card-glow";
import { useRedeVisao } from "../contexts/RedeVisaoContext";

// Componente global "Visualização da Rede" — reutilizável em qualquer módulo
// operacional multi-tenant. Não renderiza nada para usuários franqueados
// (eles nunca veem o seletor; o tenantId da própria franquia já é aplicado
// automaticamente pelo RedeVisaoContext).
interface RedeVisaoBarProps {
  /** Quando false, oculta a opção de rede ("TechDriver Holding") — usado em telas de
   * monitoramento ao vivo, onde misturar dados de franquias diferentes no
   * mesmo mapa/painel não faz sentido operacional. A tela chamadora deve
   * garantir que uma franquia específica seja selecionada automaticamente. */
  permitirTodas?: boolean;
}

// Tenant Matriz criado pelo seed (slug fixo). Ver a Holding É ver a rede
// inteira — não uma "franquia" à parte —, então onde existe a opção de rede
// ela some da lista e dá nome à própria opção de rede.
export const HOLDING_SLUG = "techdriver-holding";
const HOLDING_LABEL = "TechDriver Holding";

const RedeVisaoBar: React.FC<RedeVisaoBarProps> = ({ permitirTodas = true }) => {
  const { isMaster, tenants, tenantsLoading, franquiaId, setFranquiaId, franquiaSelecionadaNome } = useRedeVisao();

  const holdingId = tenants.find((t) => t.slug === HOLDING_SLUG)?.id;
  // Seleção antiga (localStorage) apontando pra Holding como tenant vira a
  // visão de rede, que é o que ela representa.
  React.useEffect(() => {
    if (permitirTodas && holdingId && franquiaId === holdingId) setFranquiaId("");
  }, [permitirTodas, holdingId, franquiaId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isMaster) return null;

  const opcoes = permitirTodas ? tenants.filter((t) => t.id !== holdingId) : tenants;

  const ACCENT = "#3C82FF";

  return (
    <div
      className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 px-4 py-3 print:hidden"
      style={{ boxShadow: `0 14px 34px -22px ${ACCENT}55` }}
    >
      <CardGlow accent={ACCENT} secondary={ACCENT} />

      <div className="relative flex flex-wrap items-center gap-4">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 12px ${ACCENT}33` }}
          >
            <Globe2 size={14} />
          </span>
          Visualização da Rede
        </span>
        <div className="w-64">
          <Select value={franquiaId || "TODAS"} onValueChange={(v) => setFranquiaId(v === "TODAS" ? "" : v)}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione uma Franquia" />
            </SelectTrigger>
            <SelectContent>
              {permitirTodas && <SelectItem value="TODAS">{HOLDING_LABEL}</SelectItem>}
              {tenantsLoading && <SelectItem value="__loading" disabled>Carregando franquias...</SelectItem>}
              {opcoes.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <span
        className="relative inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold text-[#3C82FF]"
        style={{ borderColor: `${ACCENT}4D`, backgroundColor: `${ACCENT}1A`, boxShadow: `0 0 16px ${ACCENT}22` }}
      >
        {franquiaId ? <Building2 size={13} /> : <Globe2 size={13} />}
        Visualizando: {franquiaSelecionadaNome ?? HOLDING_LABEL}
      </span>
    </div>
  );
};

export default RedeVisaoBar;
