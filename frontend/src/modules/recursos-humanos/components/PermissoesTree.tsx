import React, { useState } from "react";
import { ChevronDown, ChevronRight, CheckSquare, Square } from "lucide-react";
import { Checkbox } from "../../../components/ui/checkbox";
import { MODULOS_PERMISSAO, PermissoesState, permissoesVazias } from "../../../services/recursos-humanos-mock.service";

interface PermissoesTreeProps {
  value: PermissoesState;
  onChange: (novo: PermissoesState) => void;
  readOnly?: boolean;
}

const PermissoesTree: React.FC<PermissoesTreeProps> = ({ value, onChange, readOnly }) => {
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());

  const toggleExpandido = (chave: string) => {
    setExpandidos((prev) => {
      const novo = new Set(prev);
      if (novo.has(chave)) novo.delete(chave); else novo.add(chave);
      return novo;
    });
  };

  const setAcao = (moduloKey: string, acaoKey: string, ativo: boolean) => {
    if (readOnly) return;
    onChange({ ...value, [moduloKey]: { ...value[moduloKey], [acaoKey]: ativo } });
  };

  const setModulo = (moduloKey: string, ativo: boolean) => {
    if (readOnly) return;
    const modulo = MODULOS_PERMISSAO.find((m) => m.key === moduloKey);
    if (!modulo) return;
    const novoModulo: Record<string, boolean> = {};
    modulo.acoes.forEach((a) => { novoModulo[a.key] = ativo; });
    onChange({ ...value, [moduloKey]: novoModulo });
  };

  const selecionarTudo = () => {
    if (readOnly) return;
    const novo: PermissoesState = {};
    MODULOS_PERMISSAO.forEach((m) => {
      novo[m.key] = {};
      m.acoes.forEach((a) => { novo[m.key][a.key] = true; });
    });
    onChange(novo);
  };

  const limparTudo = () => {
    if (readOnly) return;
    onChange(permissoesVazias());
  };

  return (
    <div className="space-y-3">
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={selecionarTudo} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700">
            <CheckSquare size={13} /> Selecionar Tudo
          </button>
          <button type="button" onClick={limparTudo} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700">
            <Square size={13} /> Limpar Tudo
          </button>
        </div>
      )}

      <div className="divide-y divide-neutral-800 overflow-hidden rounded-lg border border-neutral-800">
        {MODULOS_PERMISSAO.map((modulo) => {
          const acoesModulo = value[modulo.key] ?? {};
          const marcadas = modulo.acoes.filter((a) => acoesModulo[a.key]).length;
          const estado: boolean | "indeterminate" = marcadas === 0 ? false : marcadas === modulo.acoes.length ? true : "indeterminate";
          const aberto = expandidos.has(modulo.key);

          return (
            <div key={modulo.key} className="bg-neutral-900">
              <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                <button type="button" onClick={() => toggleExpandido(modulo.key)} className="text-neutral-500 transition hover:text-neutral-300">
                  {aberto ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
                <Checkbox checked={estado} onCheckedChange={(v) => setModulo(modulo.key, v === true)} disabled={readOnly} />
                <button type="button" onClick={() => toggleExpandido(modulo.key)} className="flex-1 text-left text-sm font-semibold text-white">
                  {modulo.label}
                </button>
                <span className="text-xs text-neutral-500">{marcadas}/{modulo.acoes.length}</span>
              </div>
              {aberto && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-neutral-800 bg-neutral-950/60 px-4 py-3 sm:grid-cols-3">
                  {modulo.acoes.map((acao) => (
                    <label key={acao.key} className="flex items-center gap-2 text-sm text-neutral-300">
                      <Checkbox checked={!!acoesModulo[acao.key]} onCheckedChange={(v) => setAcao(modulo.key, acao.key, v === true)} disabled={readOnly} />
                      {acao.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PermissoesTree;
