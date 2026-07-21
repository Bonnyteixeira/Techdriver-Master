import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus, Edit3, Trash2, Power, PowerOff, Archive, Copy, DollarSign, Shield, Split, FileClock } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useToast } from "../../../../components/ui/toast";
import { ServicosPageHeader, ServicosTopNav, SectionCard, exportarCsv } from "../../components/shared";
import { auditoriaServicosService, RegistroAuditoria, AcaoAuditoria, LABEL_ACAO } from "../../../../services/servicos-personalizados-mock.service";

const ICONE_ACAO: Record<AcaoAuditoria, React.ReactNode> = {
  CRIACAO: <Plus size={15} className="text-emerald-400" />,
  EDICAO: <Edit3 size={15} className="text-sky-400" />,
  EXCLUSAO: <Trash2 size={15} className="text-rose-400" />,
  ATIVACAO: <Power size={15} className="text-emerald-400" />,
  DESATIVACAO: <PowerOff size={15} className="text-neutral-400" />,
  ARQUIVAMENTO: <Archive size={15} className="text-amber-400" />,
  DUPLICACAO: <Copy size={15} className="text-purple-400" />,
  ALTERACAO_PRECO: <DollarSign size={15} className="text-emerald-400" />,
  ALTERACAO_REGRAS: <Shield size={15} className="text-sky-400" />,
  ALTERACAO_DISTRIBUICAO: <Split size={15} className="text-purple-400" />,
};

const FILTROS: (AcaoAuditoria | "TODAS")[] = ["TODAS", "CRIACAO", "EDICAO", "EXCLUSAO", "ATIVACAO", "DESATIVACAO", "ARQUIVAMENTO", "DUPLICACAO", "ALTERACAO_PRECO", "ALTERACAO_REGRAS", "ALTERACAO_DISTRIBUICAO"];

const AuditoriaPage: React.FC = () => {
  const rede = useRedeVisao();
  const { toast } = useToast();
  const [registros, setRegistros] = useState<RegistroAuditoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<AcaoAuditoria | "TODAS">("TODAS");

  useEffect(() => {
    setLoading(true);
    auditoriaServicosService.list(rede.tenantId).then(setRegistros).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const filtrados = useMemo(() => registros.filter((r) => filtro === "TODAS" || r.acao === filtro), [registros, filtro]);

  const exportar = () => {
    exportarCsv("auditoria-servicos", ["Data", "Ação", "Serviço", "Detalhe", "Usuário"],
      filtrados.map((r) => [new Date(r.data).toLocaleString("pt-BR"), LABEL_ACAO[r.acao], r.servicoNome, r.detalhe, r.usuario]));
    toast({ variant: "success", title: "Auditoria exportada" });
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader
        title="Auditoria"
        subtitle="Trilha completa de alterações nos serviços da rede."
        actions={<button onClick={exportar} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <ServicosTopNav />
      <RedeVisaoBar />

      <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
        {FILTROS.map((f) => (
          <button key={f} onClick={() => setFiltro(f)} className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${filtro === f ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>
            {f === "TODAS" ? "Todas" : LABEL_ACAO[f]}
          </button>
        ))}
      </div>

      <SectionCard>
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : filtrados.length === 0 ? (
          <div className="py-10 text-center"><FileClock size={26} className="mx-auto mb-2 text-neutral-600" /><p className="text-sm text-neutral-400">Nenhum registro de auditoria para o filtro selecionado.</p></div>
        ) : (
          <div className="space-y-1.5">
            {filtrados.map((r) => (
              <div key={r.id} className="flex items-start gap-3 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-900">{ICONE_ACAO[r.acao]}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold text-white">{LABEL_ACAO[r.acao]}</span>
                    <span className="text-xs text-neutral-500">·</span>
                    <span className="text-sm text-neutral-300">{r.servicoNome}</span>
                  </div>
                  <p className="text-xs text-neutral-500">{r.detalhe}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs text-neutral-400">{new Date(r.data).toLocaleDateString("pt-BR")}</p>
                  <p className="text-[11px] text-neutral-600">{new Date(r.data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {r.usuario}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default AuditoriaPage;
