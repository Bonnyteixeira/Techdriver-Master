import React, { useState } from "react";
import { ChevronDown, ChevronRight, CheckSquare, Square } from "lucide-react";
import { Checkbox } from "./ui/checkbox";
import { MODULOS_PERMISSAO, PermissoesState, permissoesVazias } from "../lib/modulosPermissao";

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

  const setItem = (moduloKey: string, itemKey: string, ativo: boolean) => {
    if (readOnly) return;
    const atual = value[moduloKey] ?? { habilitado: false, itens: {} };
    const itens = { ...atual.itens, [itemKey]: ativo };
    const habilitado = ativo || Object.values(itens).some(Boolean);
    onChange({ ...value, [moduloKey]: { habilitado, itens } });
  };

  const setModulo = (moduloKey: string, ativo: boolean) => {
    if (readOnly) return;
    const modulo = MODULOS_PERMISSAO.find((m) => m.key === moduloKey);
    if (!modulo) return;
    const itens: Record<string, boolean> = {};
    modulo.acoes.forEach((a) => { itens[a.key] = ativo; });
    onChange({ ...value, [moduloKey]: { habilitado: ativo, itens } });
  };

  const selecionarTudo = () => {
    if (readOnly) return;
    const novo: PermissoesState = {};
    MODULOS_PERMISSAO.forEach((m) => {
      const itens: Record<string, boolean> = {};
      m.acoes.forEach((a) => { itens[a.key] = true; });
      novo[m.key] = { habilitado: true, itens };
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
          const itensModulo = value[modulo.key]?.itens ?? {};
          const marcadas = modulo.acoes.filter((a) => itensModulo[a.key]).length;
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
                      <Checkbox checked={!!itensModulo[acao.key]} onCheckedChange={(v) => setItem(modulo.key, acao.key, v === true)} disabled={readOnly} />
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
