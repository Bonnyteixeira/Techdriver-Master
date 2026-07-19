import React from "react";
import { Globe2, Building2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { useRedeVisao } from "../contexts/RedeVisaoContext";

// Componente global "Visualização da Rede" — reutilizável em qualquer módulo
// operacional multi-tenant. Não renderiza nada para usuários franqueados
// (eles nunca veem o seletor; o tenantId da própria franquia já é aplicado
// automaticamente pelo RedeVisaoContext).
interface RedeVisaoBarProps {
  /** Quando false, oculta a opção "Todas as Franquias" — usado em telas de
   * monitoramento ao vivo, onde misturar dados de franquias diferentes no
   * mesmo mapa/painel não faz sentido operacional. A tela chamadora deve
   * garantir que uma franquia específica seja selecionada automaticamente. */
  permitirTodas?: boolean;
}

const RedeVisaoBar: React.FC<RedeVisaoBarProps> = ({ permitirTodas = true }) => {
  const { isMaster, tenants, tenantsLoading, franquiaId, setFranquiaId, franquiaSelecionadaNome } = useRedeVisao();

  if (!isMaster) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Visualização da Rede</span>
        <div className="w-64">
          <Select value={franquiaId || "TODAS"} onValueChange={(v) => setFranquiaId(v === "TODAS" ? "" : v)}>
            <SelectTrigger label="Franquia">
              <SelectValue placeholder="Selecione uma Franquia" />
            </SelectTrigger>
            <SelectContent>
              {permitirTodas && <SelectItem value="TODAS">Todas as Franquias</SelectItem>}
              {tenantsLoading && <SelectItem value="__loading" disabled>Carregando franquias...</SelectItem>}
              {tenants.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0055FF]/30 bg-[#0055FF]/10 px-3 py-1.5 text-xs font-semibold text-[#3C82FF]">
        {franquiaId ? <Building2 size={13} /> : <Globe2 size={13} />}
        Visualizando: {franquiaSelecionadaNome ?? "Toda Rede"}
      </span>
    </div>
  );
};

export default RedeVisaoBar;
