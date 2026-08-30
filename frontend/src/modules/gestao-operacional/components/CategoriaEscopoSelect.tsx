import React, { useEffect, useMemo, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";

// Ressalva 1 — o escopo "categoria" de uma Regra Operacional / Repasse é o
// `service_categories.id` real da franquia (é o que a corrida carrega e o que
// OperationalRulesService.resolve() casa). Antes era um Input de texto livre,
// que nunca batia com o id → a regra por categoria não tinha efeito.
const VALOR_TODAS = "__todas__";

export function useCategoriasCorrida(tenantId?: string) {
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    serviceCategoriesService
      .list(tenantId, true)
      .then((cats) => { if (vivo) setCategorias(cats); })
      .catch(() => { if (vivo) setCategorias([]); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [tenantId]);

  const nomePorId = useMemo(() => {
    const m = new Map<string, string>();
    categorias.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [categorias]);

  return { categorias, carregando, nomePorId };
}

// Rótulo do escopo de uma regra na tabela "Regras Configuradas".
export function rotuloEscopo(
  categoriaId: string | null,
  cidade: string | null,
  nomePorId: Map<string, string>,
): string {
  if (!categoriaId && !cidade) return "Padrão do tenant";
  const cat = categoriaId
    ? (nomePorId.get(categoriaId) ?? "Categoria removida")
    : "Todas categorias";
  return `${cat} / ${cidade ?? "Todas cidades"}`;
}

interface Props {
  value: string;                 // "" = todas
  onChange: (categoriaId: string) => void;
  categorias: ServiceCategory[];
  carregando?: boolean;
}

const CategoriaEscopoSelect: React.FC<Props> = ({ value, onChange, categorias, carregando }) => {
  // Se a regra em edição aponta pra uma categoria que não está mais na lista
  // (inativa/arquivada), ainda mostramos a opção pra não perder o vínculo.
  const orfa = value && !categorias.some((c) => c.id === value);

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-neutral-400">Categoria de corrida (opcional)</label>
      <Select value={value || VALOR_TODAS} onValueChange={(v) => onChange(v === VALOR_TODAS ? "" : v)}>
        <SelectTrigger><SelectValue placeholder={carregando ? "Carregando..." : "Todas as categorias"} /></SelectTrigger>
        <SelectContent>
          <SelectItem value={VALOR_TODAS}>Todas as categorias</SelectItem>
          {categorias.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          {orfa && <SelectItem value={value}>Categoria selecionada (inativa/arquivada)</SelectItem>}
        </SelectContent>
      </Select>
      {categorias.length === 0 && !carregando && (
        <p className="mt-1 text-[11px] text-neutral-500">Nenhuma categoria ativa nesta operação — a regra valerá para todas.</p>
      )}
    </div>
  );
};

export default CategoriaEscopoSelect;
