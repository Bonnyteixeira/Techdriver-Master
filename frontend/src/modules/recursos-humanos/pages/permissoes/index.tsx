import React, { useState } from "react";
import { Save, ClipboardCopy } from "lucide-react";
import {
  funcionariosService, Funcionario,
  funcoesService, Funcao,
  clonarPermissoes, contarPermissoesAtivas, PermissoesState,
} from "../../../../services/recursos-humanos-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard } from "../../components/shared";
import PermissoesTree from "../../components/PermissoesTree";
import { useCarregamento } from "../../../../hooks/useCarregamento";

type Alvo = "FUNCIONARIO" | "FUNCAO";

const Permissoes: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";

  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [alvo, setAlvo] = useState<Alvo>("FUNCIONARIO");
  const [selecionadoId, setSelecionadoId] = useState("");
  const [permissoes, setPermissoes] = useState<PermissoesState | null>(null);
  const [copiarDe, setCopiarDe] = useState("");
  const [mensagem, setMensagem] = useState<string | null>(null);

  const { loading, recarregar: carregar } = useCarregamento(() => {
    return Promise.all([funcionariosService.list(rede.tenantId), funcoesService.list(rede.tenantId)])
      .then(([f, fn]) => { setFuncionarios(f); setFuncoes(fn); });
  }, [rede.tenantId]);

  // Trocar o alvo (funcionário ↔ função) limpa a seleção — ajuste no próprio render.
  const [alvoAnterior, setAlvoAnterior] = useState(alvo);
  if (alvoAnterior !== alvo) {
    setAlvoAnterior(alvo);
    setSelecionadoId("");
    setPermissoes(null);
  }

  // `permissoes` é a cópia editável da árvore do item selecionado: re-clonada
  // sempre que a origem muda (outra seleção ou lista recarregada do backend),
  // no próprio render em vez de um effect que pintava a árvore antiga antes.
  const origemPermissoes = !selecionadoId
    ? null
    : alvo === "FUNCIONARIO"
      ? funcionarios.find((x) => x.id === selecionadoId)?.permissoes ?? null
      : funcoes.find((x) => x.id === selecionadoId)?.permissoesPadrao ?? null;
  const [origemAplicada, setOrigemAplicada] = useState(origemPermissoes);
  if (origemAplicada !== origemPermissoes) {
    setOrigemAplicada(origemPermissoes);
    setPermissoes(origemPermissoes ? clonarPermissoes(origemPermissoes) : null);
  }

  const listaAlvo = alvo === "FUNCIONARIO" ? funcionarios : funcoes;

  const aplicarCopia = () => {
    if (!copiarDe) return;
    const origem = alvo === "FUNCIONARIO" ? funcionarios.find((f) => f.id === copiarDe) : funcoes.find((f) => f.id === copiarDe);
    if (!origem) return;
    const p = "permissoes" in origem ? origem.permissoes : origem.permissoesPadrao;
    setPermissoes(clonarPermissoes(p));
  };

  const salvar = async () => {
    if (!selecionadoId || !permissoes) return;
    if (alvo === "FUNCIONARIO") await funcionariosService.update(selecionadoId, { permissoes }, autor);
    else await funcoesService.update(selecionadoId, { permissoesPadrao: permissoes }, autor);
    setMensagem("Permissões salvas com sucesso.");
    carregar();
    setTimeout(() => setMensagem(null), 3000);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <RHPageHeader title="Permissões" subtitle="Central de controle granular de acessos por funcionário ou por função." />
      <RHTopNav />
      <RedeVisaoBar />

      {mensagem && <div className="rounded-xl border border-emerald-800/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">{mensagem}</div>}

      <SectionCard title="Editar Permissões" description="Selecione um funcionário ou uma função para visualizar e editar as permissões concedidas." helpKey="recursos_humanos.permissoes">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo</label>
            <select value={alvo} onChange={(e) => setAlvo(e.target.value as Alvo)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
              <option value="FUNCIONARIO">Funcionário</option>
              <option value="FUNCAO">Função</option>
            </select>
          </div>
          <div className="min-w-[220px] flex-1 space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">{alvo === "FUNCIONARIO" ? "Funcionário" : "Função"}</label>
            <select value={selecionadoId} onChange={(e) => setSelecionadoId(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
              <option value="">{loading ? "Carregando..." : "Selecione"}</option>
              {listaAlvo.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </select>
          </div>

          {selecionadoId && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Copiar de</label>
                <select value={copiarDe} onChange={(e) => setCopiarDe(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione</option>
                  {listaAlvo.filter((item) => item.id !== selecionadoId).map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                </select>
              </div>
              <button type="button" onClick={aplicarCopia} disabled={!copiarDe} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50">
                <ClipboardCopy size={13} /> Aplicar Cópia
              </button>
            </>
          )}
        </div>

        {selecionadoId && permissoes && (
          <div className="mt-4 space-y-3.5">
            <PermissoesTree value={permissoes} onChange={setPermissoes} />
            <button onClick={() => void salvar()} className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
              <Save size={15} /> Salvar Permissões
            </button>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Visão Geral" description="Quantidade de permissões concedidas por funcionário.">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-2.5">Funcionário</th><th className="px-4 py-2.5">Perfil de Acesso</th><th className="px-4 py-2.5 text-center">Permissões Concedidas</th></tr>
            </thead>
            <tbody>
              {funcionarios.length === 0 ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-neutral-500">Nenhum funcionário cadastrado.</td></tr>
              ) : funcionarios.map((f) => {
                const { ativas, total } = contarPermissoesAtivas(f.permissoes);
                return (
                  <tr key={f.id} className="border-b border-neutral-800">
                    <td className="px-4 py-2.5 text-white">{f.nome}</td>
                    <td className="px-4 py-2.5 text-neutral-400">{f.perfilAcesso || "—"}</td>
                    <td className="px-4 py-2.5 text-center text-neutral-300">{ativas}/{total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default Permissoes;
