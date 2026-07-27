import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, FileEdit, KeyRound, ShieldX, Ticket, UserPlus } from "lucide-react";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { atividadesPassageirosService, AtividadePassageiro, TipoAtividade } from "../../../../services/passageiros-mock.service";
import { PassageirosPageHeader, PassageirosTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const TIPO_CFG: Record<TipoAtividade, { label: string; icon: React.ReactNode; cls: string }> = {
  CADASTRO: { label: "Cadastro", icon: <UserPlus size={13} />, cls: "text-[#0055FF] bg-blue-500/10 border-blue-800/40" },
  ALTERACAO_CADASTRAL: { label: "Alteração Cadastral", icon: <FileEdit size={13} />, cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  TROCA_SENHA: { label: "Troca de Senha", icon: <KeyRound size={13} />, cls: "text-neutral-300 bg-neutral-800 border-neutral-700" },
  BLOQUEIO: { label: "Bloqueio", icon: <ShieldX size={13} />, cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  SUSPENSAO: { label: "Suspensão", icon: <AlertTriangle size={13} />, cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  USO_CUPOM: { label: "Uso de Cupom", icon: <Ticket size={13} />, cls: "text-purple-300 bg-purple-500/10 border-purple-800/40" },
  AVALIACAO_RECEBIDA: { label: "Avaliação Recebida", icon: <CheckCircle2 size={13} />, cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  APROVACAO: { label: "Aprovação", icon: <CheckCircle2 size={13} />, cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  ADVERTENCIA: { label: "Advertência", icon: <AlertTriangle size={13} />, cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
};

const CFG_PADRAO = { label: "Atividade", icon: <FileEdit size={13} />, cls: "text-neutral-300 bg-neutral-800 border-neutral-700" };

const PERIODOS = ["Todos", "Hoje", "7 Dias", "30 Dias"] as const;

const HistoricoAtividades: React.FC = () => {
  const rede = useRedeVisao();
  const [atividades, setAtividades] = useState<AtividadePassageiro[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);

  const [periodo, setPeriodo] = useState<typeof PERIODOS[number]>("Todos");
  const [tipoFiltro, setTipoFiltro] = useState<TipoAtividade | "TODOS">("TODOS");
  const [passageiroFiltro, setPassageiroFiltro] = useState<string>("TODOS");

  useEffect(() => {
    setLoading(true);
    Promise.all([atividadesPassageirosService.list(rede.tenantId), listarPassageiros({ tenantId: rede.tenantId, limit: 100 })])
      .then(([lista, res]) => { setAtividades(lista); setPassageiros(res.data); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const filtradas = useMemo(() => {
    const agora = new Date();
    return atividades.filter((a) => {
      if (tipoFiltro !== "TODOS" && a.tipo !== tipoFiltro) return false;
      if (passageiroFiltro !== "TODOS" && a.passageiroId !== passageiroFiltro) return false;
      if (periodo === "Todos") return true;
      const data = new Date(a.data);
      const dias = periodo === "Hoje" ? 1 : periodo === "7 Dias" ? 7 : 30;
      const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
      return data >= limite;
    });
  }, [atividades, periodo, tipoFiltro, passageiroFiltro]);

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader title="Histórico de Atividades" subtitle="Timeline completa das ações dos passageiros." back />
      <PassageirosTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Período</label>
            <select value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-52">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Evento</label>
            <select value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value as typeof tipoFiltro)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {(Object.keys(TIPO_CFG) as TipoAtividade[]).map((t) => <option key={t} value={t}>{TIPO_CFG[t].label}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-52">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Passageiro</label>
            <select value={passageiroFiltro} onChange={(e) => setPassageiroFiltro(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {passageiros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando histórico...</p>
        ) : filtradas.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-400">Nenhuma atividade registrada para este filtro.</p>
        ) : (
          <ol className="space-y-0">
            {filtradas.map((a, idx) => {
              const cfg = TIPO_CFG[a.tipo] ?? CFG_PADRAO;
              return (
                <li key={a.id} className="relative flex gap-3 pb-5 pl-1 last:pb-0">
                  {idx < filtradas.length - 1 && <span className="absolute left-[15px] top-6 h-full w-px bg-neutral-800" />}
                  <span className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${cfg.cls}`}>{cfg.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{cfg.label} <span className="font-normal text-neutral-400">· {a.passageiroNome}</span></p>
                      <span className="text-xs text-neutral-500">{new Date(a.data).toLocaleString("pt-BR")}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-neutral-400">{a.descricao}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};

export default HistoricoAtividades;
