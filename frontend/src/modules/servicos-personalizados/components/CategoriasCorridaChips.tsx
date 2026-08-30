import React, { useEffect, useState } from "react";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";

// CAT-01 — seleção de Categorias de Corrida compatíveis com um Serviço
// Personalizado. As opções são as ServiceCategory REAIS e ativas do tenant
// (service_categories), e o valor gravado é o `id` de cada uma — nunca um
// enum fixo, nunca o agrupamento visual de serviços.
interface Props {
  /** ids de ServiceCategory já selecionados */
  selected: string[];
  onChange: (ids: string[]) => void;
}

const CategoriasCorridaChips: React.FC<Props> = ({ selected, onChange }) => {
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    setErro(false);
    serviceCategoriesService
      .list(tenantId, true)
      .then((cats) => { if (vivo) setCategorias(cats); })
      .catch(() => { if (vivo) setErro(true); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [tenantId]);

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  if (carregando) return <p className="text-xs text-neutral-500">Carregando categorias...</p>;
  if (erro) return <p className="text-xs text-red-400">Não foi possível carregar as categorias de corrida.</p>;
  if (categorias.length === 0) {
    return (
      <p className="text-xs text-neutral-500">
        Nenhuma categoria de corrida ativa nesta operação. Sem categorias selecionadas, o serviço vale para todas.
      </p>
    );
  }

  // ids selecionados que não existem mais (categoria removida/renomeada)
  const orfaos = selected.filter((id) => !categorias.some((c) => c.id === id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {categorias.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => toggle(c.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              selected.includes(c.id)
                ? "border-[#0055FF] bg-[#0055FF]/15 text-white"
                : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>
      {selected.length === 0 && (
        <p className="text-[11px] text-neutral-500">Nenhuma selecionada — o serviço fica disponível para todas as categorias.</p>
      )}
      {orfaos.length > 0 && (
        <p className="text-[11px] text-amber-400">
          {orfaos.length} categoria(s) selecionada(s) não existe(m) mais e será(ão) ignorada(s) ao salvar.
        </p>
      )}
    </div>
  );
};

export default CategoriasCorridaChips;
