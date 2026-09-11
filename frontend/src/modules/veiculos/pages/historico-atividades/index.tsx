import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Calendar, Car, CheckCircle2, FileEdit, ListFilter, Shuffle, ShieldX, UploadCloud, UserPlus, XCircle } from "lucide-react";
import { listarVeiculos, Veiculo } from "../../../../services/veiculos.service";
import { atividadesVeiculoService, AtividadeVeiculo, TipoAtividadeVeiculo } from "../../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav, SectionCard } from "../../components/shared";
import { FilterBar, FilterField } from "../../../../components/ui/filter-bar";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const TIPO_CFG: Record<TipoAtividadeVeiculo, { label: string; icon: React.ReactNode; cls: string }> = {
  CADASTRO: { label: "Cadastro", icon: <UserPlus size={13} />, cls: "text-[#0055FF] bg-blue-500/10 border-blue-800/40" },
  ALTERACAO: { label: "Alteração", icon: <FileEdit size={13} />, cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  TROCA_MOTORISTA: { label: "Troca de Motorista", icon: <Shuffle size={13} />, cls: "text-purple-300 bg-purple-500/10 border-purple-800/40" },
  UPLOAD_DOCUMENTO: { label: "Upload de Documento", icon: <UploadCloud size={13} />, cls: "text-neutral-300 bg-neutral-800 border-neutral-700" },
  APROVACAO: { label: "Aprovação", icon: <CheckCircle2 size={13} />, cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  REPROVACAO: { label: "Reprovação", icon: <XCircle size={13} />, cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  BLOQUEIO: { label: "Bloqueio", icon: <ShieldX size={13} />, cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  SUSPENSAO: { label: "Suspensão", icon: <AlertTriangle size={13} />, cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
};

const PERIODOS = ["Todos", "Hoje", "7 Dias", "30 Dias"] as const;

const HistoricoAtividades: React.FC = () => {
  const rede = useRedeVisao();
  const [atividades, setAtividades] = useState<AtividadeVeiculo[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [loading, setLoading] = useState(true);

  const [periodo, setPeriodo] = useState<typeof PERIODOS[number]>("Todos");
  const [tipoFiltro, setTipoFiltro] = useState<TipoAtividadeVeiculo | "TODOS">("TODOS");
  const [veiculoFiltro, setVeiculoFiltro] = useState<string>("TODOS");

  useEffect(() => {
    setLoading(true);
    Promise.all([atividadesVeiculoService.list(), listarVeiculos({ tenantId: rede.tenantId, limit: 100 })])
      .then(([lista, res]) => { setAtividades(lista); setVeiculos(res.data); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const filtradas = useMemo(() => {
    const agora = new Date();
    return atividades.filter((a) => {
      if (tipoFiltro !== "TODOS" && a.tipo !== tipoFiltro) return false;
      if (veiculoFiltro !== "TODOS" && a.veiculoId !== veiculoFiltro) return false;
      if (periodo === "Todos") return true;
      const data = new Date(a.data);
      const dias = periodo === "Hoje" ? 1 : periodo === "7 Dias" ? 7 : 30;
      const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
      return data >= limite;
    });
  }, [atividades, periodo, tipoFiltro, veiculoFiltro]);

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader title="Histórico de Atividades" subtitle="Timeline completa dos eventos da frota." back />
      <VeiculosTopNav />
      <RedeVisaoBar />

      {(() => {
        const filtroAtivo = periodo !== "Todos" || tipoFiltro !== "TODOS" || veiculoFiltro !== "TODOS";
        const limpar = () => { setPeriodo("Todos"); setTipoFiltro("TODOS"); setVeiculoFiltro("TODOS"); };
        return (
          <FilterBar columns={3} accent="#3C82FF" active={filtroAtivo} onClear={limpar}>
            <FilterField label="Período" icon={<Calendar size={13} />}>
              <select value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)}>
                {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </FilterField>
            <FilterField label="Tipo de Evento" icon={<ListFilter size={13} />}>
              <select value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value as typeof tipoFiltro)}>
                <option value="TODOS">Todos</option>
                {(Object.keys(TIPO_CFG) as TipoAtividadeVeiculo[]).map((t) => <option key={t} value={t}>{TIPO_CFG[t].label}</option>)}
              </select>
            </FilterField>
            <FilterField label="Veículo" icon={<Car size={13} />}>
              <select value={veiculoFiltro} onChange={(e) => setVeiculoFiltro(e.target.value)}>
                <option value="TODOS">Todos</option>
                {veiculos.map((v) => <option key={v.id} value={v.id}>{v.placa}</option>)}
              </select>
            </FilterField>
          </FilterBar>
        );
      })()}

      <SectionCard title="Linha do Tempo" description="Eventos da frota em ordem cronológica." accent>
        {loading ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando histórico...</p>
        ) : filtradas.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-400">Nenhuma atividade registrada para este filtro.</p>
        ) : (
          <ol className="space-y-0">
            {filtradas.map((a, idx) => {
              const cfg = TIPO_CFG[a.tipo];
              return (
                <li key={a.id} className="relative flex gap-3 pb-5 pl-1 last:pb-0">
                  {idx < filtradas.length - 1 && <span className="absolute left-[15px] top-6 h-full w-px bg-neutral-800" />}
                  <span className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${cfg.cls}`}>{cfg.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{cfg.label} <span className="font-normal text-neutral-400">· {a.veiculoPlaca}</span></p>
                      <span className="text-xs text-neutral-500">{new Date(a.data).toLocaleString("pt-BR")}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-neutral-400">{a.descricao}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </SectionCard>
    </div>
  );
};

export default HistoricoAtividades;
