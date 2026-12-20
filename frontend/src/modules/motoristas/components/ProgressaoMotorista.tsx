import React, { useState } from "react";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { AlertTriangle, Award, CheckCircle2, CircleSlash, Lock, RefreshCw, RotateCcw, ShieldCheck, Unlock } from "lucide-react";
import { useToast } from "../../../components/ui/toast";
import {
  CategoriaDoMotorista, DetalheProgressao, fmtCriterio, msgErroApi, progressaoService, ROTULO_ORIGEM, ROTULO_STATUS,
} from "../../../services/progressao.service";
import { MotivoDialog, SectionCard } from "./shared";

const corStatus: Record<string, string> = {
  ATIVA: "border-emerald-800/60 bg-emerald-950/30 text-emerald-300",
  AVISO: "border-amber-800/60 bg-amber-950/30 text-amber-300",
  REMOVIDA: "border-red-900/60 bg-red-950/30 text-red-300",
};
const dataBR = (v?: string | null) => (v ? new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString("pt-BR") : "—");
const dataHoraBR = (v?: string | null) => (v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

type Acao = { tipo: "conceder" | "remover"; cat: CategoriaDoMotorista } | null;

/** Seção "Categorias e nível" nos detalhes do motorista (progressão real). */
export const ProgressaoMotoristaSection: React.FC<{ motoristaId: string }> = ({ motoristaId }) => {
  const { toast } = useToast();
  const [d, setD] = useState<DetalheProgressao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [acao, setAcao] = useState<Acao>(null);

  const { loading } = useCarregamento(
    (ativo) => progressaoService.detalhe(motoristaId)
      .then((x) => { if (ativo()) { setD(x); setErro(null); } })
      .catch((e) => { if (ativo()) setErro(msgErroApi(e, "Não foi possível carregar a progressão.")); }),
    [motoristaId],
  );

  const executar = async (fn: () => Promise<DetalheProgressao>, ok: string) => {
    setOcupado(true);
    try {
      setD(await fn());
      toast({ variant: "success", title: ok });
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível concluir", description: msgErroApi(e, "Tente novamente.") });
    } finally {
      setOcupado(false);
    }
  };

  if (erro) return <SectionCard title="Categorias e nível"><p className="text-sm text-red-300">{erro}</p></SectionCard>;
  if (loading || !d) return <SectionCard title="Categorias e nível"><p className="text-sm text-neutral-500">Carregando progressão...</p></SectionCard>;

  const m = d.metricas;
  return (
    <SectionCard title="Categorias e nível" description={d.progressaoAtiva ? `Última avaliação: ${dataHoraBR(d.calculadoEm)}` : "Progressão desligada nesta franquia — o despacho usa a categoria do veículo."}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Corridas concluídas", String(m.corridasConcluidas)],
              ["Nota", m.nota != null ? `${m.nota.toFixed(2)} (${m.avaliacoes})` : "Sem avaliações"],
              ["Aceitação", m.aceitacaoPct != null ? `${m.aceitacaoPct}%` : `— (${m.ofertasRespondidas} ofertas)`],
              ["Cancelamento", m.cancelamentoPct != null ? `${m.cancelamentoPct}%` : `— (${m.corridasAceitas} aceitas)`],
              ["Dias na plataforma", String(m.diasPlataforma)],
            ].map(([r, v]) => (
              <div key={r} className="rounded-lg border border-neutral-800 bg-neutral-900/50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-neutral-500">{r}</p>
                <p className="mt-1 text-sm font-semibold text-white">{v}</p>
              </div>
            ))}
          </div>
          {d.progressaoAtiva && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void executar(() => progressaoService.reavaliarMotorista(motoristaId), "Motorista reavaliado")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-200 transition hover:border-[#0055FF] disabled:opacity-50"
            >
              <RefreshCw size={13} className={ocupado ? "animate-spin" : ""} /> Reavaliar
            </button>
          )}
        </div>
        <p className="text-xs text-neutral-500">
          Nota: últimas {d.regras.janelaAvaliacoes} avaliações · Taxas: últimos {d.regras.janelaDias} dias (cobradas a partir de {d.regras.minAmostraTaxas} ofertas/corridas) · Carência: {d.regras.carenciaCorridas} corridas.
        </p>

        {d.nivel && (
          <div className="rounded-xl border p-4" style={{ borderColor: `${d.nivel.atual.cor}66`, background: `${d.nivel.atual.cor}14` }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Award size={22} style={{ color: d.nivel.atual.cor }} />
                <div>
                  <p className="text-base font-bold text-white">Nível {d.nivel.atual.nome}</p>
                  <p className="text-xs text-neutral-400">
                    {d.nivel.pontosCiclo} pontos no ciclo ({dataBR(d.nivel.ciclo.inicio)} a {dataBR(d.nivel.ciclo.fim)})
                    {d.nivel.garantidoAte && ` · garantido até ${dataBR(d.nivel.garantidoAte)}`}
                  </p>
                </div>
              </div>
              <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${d.nivel.beneficiosAtivos ? corStatus.ATIVA : corStatus.AVISO}`}>
                {d.nivel.beneficiosAtivos ? "Benefícios ativos" : `Benefícios pausados: ${d.nivel.motivoPausa}`}
              </span>
            </div>
            {d.nivel.proximo && (
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-xs text-neutral-400">
                  <span>Próximo: {d.nivel.proximo.nome}</span><span>faltam {d.nivel.proximo.faltam} pontos</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-neutral-800">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (d.nivel.pontosCiclo / d.nivel.proximo.pontosMin) * 100)}%`, background: d.nivel.proximo.cor }} />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-3">
          {d.categorias.map((c) => (
            <div key={c.categoriaId} className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">{c.nome}</span>
                  {c.status ? (
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${corStatus[c.status]}`}>{ROTULO_STATUS[c.status]}</span>
                  ) : (
                    <span className="rounded-full border border-neutral-700 px-2 py-0.5 text-[11px] font-semibold text-neutral-400">Não liberada</span>
                  )}
                  {c.origem && <span className="text-[11px] text-neutral-500">{ROTULO_ORIGEM[c.origem]}{c.fixada ? " · fixada" : ""}</span>}
                  {c.entrada && <span className="rounded bg-sky-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">ENTRADA</span>}
                  {c.liberada && !c.recebendo && <span className="text-[11px] text-neutral-500">· motorista pausou esta categoria</span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!c.liberada && (
                    <button type="button" disabled={ocupado} onClick={() => setAcao({ tipo: "conceder", cat: c })} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-2.5 py-1.5 text-xs font-semibold text-neutral-200 hover:border-emerald-700 hover:text-emerald-300 disabled:opacity-50">
                      <Unlock size={13} /> Liberar
                    </button>
                  )}
                  {c.liberada && !c.entrada && (
                    <button type="button" disabled={ocupado} onClick={() => setAcao({ tipo: "remover", cat: c })} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-2.5 py-1.5 text-xs font-semibold text-neutral-200 hover:border-red-700 hover:text-red-300 disabled:opacity-50">
                      <Lock size={13} /> Remover
                    </button>
                  )}
                  {c.fixada && (
                    <button type="button" disabled={ocupado} onClick={() => void executar(() => progressaoService.voltarAutomatico(motoristaId, c.categoriaId), "Categoria voltou ao controle automático")} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-2.5 py-1.5 text-xs font-semibold text-neutral-200 hover:border-[#0055FF] disabled:opacity-50" title="Desfaz a decisão manual: o motor volta a promover/rebaixar por desempenho">
                      <RotateCcw size={13} /> Voltar ao automático
                    </button>
                  )}
                </div>
              </div>

              {c.aviso && (
                <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-300">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  {c.aviso.motivo} — {c.aviso.corridasRestantes} de {d.regras.carenciaCorridas} corridas restantes para recuperar (aviso em {dataBR(c.aviso.desde)}).
                </p>
              )}
              {!c.veiculoCompativel && (
                <p className="mt-2 flex items-start gap-1.5 text-xs text-neutral-400"><CircleSlash size={13} className="mt-0.5 shrink-0" />Veículo não atende: {c.motivosVeiculo.join("; ")}</p>
              )}
              {c.liberada && c.veiculoCompativel && c.recebendo && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-300"><ShieldCheck size={13} />Recebe corridas desta categoria</p>
              )}

              {c.criterios.length > 0 && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {c.criterios.map((i) => (
                    <div key={i.criterio} className="rounded-md border border-neutral-800 bg-neutral-950/60 px-2.5 py-2 text-xs">
                      <div className="flex items-center justify-between text-neutral-400">
                        <span>{i.rotulo}</span>
                        {i.ok ? <CheckCircle2 size={13} className={i.semAmostra ? "text-neutral-500" : "text-emerald-400"} /> : <CircleSlash size={13} className="text-red-400" />}
                      </div>
                      <p className="mt-1 font-semibold text-white">
                        {fmtCriterio({ criterio: i.criterio, valor: i.atual })}
                        <span className="font-normal text-neutral-500"> / {i.criterio === "CANCELAMENTO" ? "máx." : "mín."} {fmtCriterio({ criterio: i.criterio, valor: i.exigido })}</span>
                      </p>
                      {i.semAmostra && <p className="text-[10px] text-neutral-500">ainda sem amostra suficiente</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {d.eventos.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">Histórico</h3>
            <ul className="divide-y divide-neutral-800 text-sm">
              {d.eventos.slice(0, 15).map((e) => (
                <li key={e.id} className="flex gap-3 py-1.5">
                  <span className="w-28 shrink-0 text-xs text-neutral-500">{dataHoraBR(e.createdAt)}</span>
                  <span className="text-neutral-300">{e.descricao}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <MotivoDialog
        open={!!acao}
        onOpenChange={(aberto) => { if (!aberto) setAcao(null); }}
        destructive={acao?.tipo === "remover"}
        sugestoes={acao?.tipo === "conceder" ? ["Experiência comprovada", "Veículo premium verificado", "Decisão da gestão"] : ["Reclamações de passageiros", "Veículo fora do padrão", "Decisão da gestão"]}
        title={acao?.tipo === "conceder" ? `Liberar ${acao?.cat.nome}` : `Remover ${acao?.cat.nome ?? ""}`}
        description={acao?.tipo === "conceder"
          ? "Libera a categoria de forma fixa: o motor não a remove por desempenho até você voltar ao automático."
          : "Remove a categoria de forma fixa: o motor não a libera de novo até você voltar ao automático."}
        confirmLabel={acao?.tipo === "conceder" ? "Liberar" : "Remover"}
        onConfirm={async (motivo: string) => {
          if (!acao) return;
          const { tipo, cat } = acao;
          await executar(
            () => (tipo === "conceder" ? progressaoService.conceder(motoristaId, cat.categoriaId, motivo) : progressaoService.remover(motoristaId, cat.categoriaId, motivo)),
            tipo === "conceder" ? `${cat.nome} liberada` : `${cat.nome} removida`,
          );
        }}
      />
    </SectionCard>
  );
};
