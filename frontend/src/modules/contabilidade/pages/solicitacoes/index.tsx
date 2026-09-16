import React, { useCallback, useEffect, useState } from "react";
import { Inbox, Clock, CheckCircle2, Archive } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, StatTile } from "../../components/shared";
import { solicitacoesContabeisService, SolicitacaoContabil } from "../../../../services/contabilidade-mock.service";

// GATE 7.3 (R-5) — tela da FRANQUIA para responder às solicitações abertas pelo
// escritório de contabilidade no Portal Contábil.
const STATUS_COR: Record<string, string> = {
  OPEN: "bg-blue-500/15 text-blue-300",
  IN_PROGRESS: "bg-amber-500/15 text-amber-300",
  WAITING_FRANCHISE: "bg-amber-500/15 text-amber-300",
  ANSWERED: "bg-emerald-500/15 text-emerald-300",
  COMPLETED: "bg-neutral-700/40 text-neutral-300",
  CANCELLED: "bg-neutral-700/40 text-neutral-500",
};

const Solicitacoes: React.FC = () => {
  const rede = useRedeVisao();
  const [lista, setLista] = useState<SolicitacaoContabil[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);

  const carregar = useCallback(() => {
    setLoading(true); setErro(null);
    solicitacoesContabeisService.list(rede.tenantId ?? undefined)
      .then(setLista)
      .catch((e) => setErro(e?.response?.data?.message ?? "Selecione uma franquia para ver as solicitações."))
      .finally(() => setLoading(false));
  }, [rede.tenantId]);
  useEffect(() => { carregar(); }, [carregar]);

  const responder = async (id: string, texto: string, status?: string) => {
    await solicitacoesContabeisService.responder(id, { texto, status }, rede.tenantId ?? undefined);
    carregar();
  };

  const emAberto = lista.filter((s) => ["OPEN", "IN_PROGRESS", "WAITING_FRANCHISE"].includes(s.status)).length;
  const respondidas = lista.filter((s) => s.status === "ANSWERED").length;
  const concluidas = lista.filter((s) => ["COMPLETED", "CANCELLED"].includes(s.status)).length;

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader title="Solicitações" subtitle="Pedidos de documentos e informações abertos pelos escritórios de contabilidade que atendem esta franquia." />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <StatTile icon={<Inbox size={18} />} label="Total de Solicitações" value={loading ? "—" : lista.length} accent="#3C82FF" />
        <StatTile icon={<Clock size={18} />} label="Em Aberto" value={loading ? "—" : emAberto} accent="#F59E0B" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Respondidas" value={loading ? "—" : respondidas} accent="#22C55E" />
        <StatTile icon={<Archive size={18} />} label="Concluídas" value={loading ? "—" : concluidas} accent="#A3A3A3" />
      </div>

      {loading ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-8 text-center text-sm text-neutral-500">Carregando…</div>
      ) : erro ? (
        <div className="rounded-xl border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">{erro}</div>
      ) : lista.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-800 bg-neutral-900/40 p-8 text-center text-sm text-neutral-500">Nenhuma solicitação.</div>
      ) : (
        <div className="space-y-2">
          {lista.map((s) => (
            <section key={s.id} className={`rounded-xl border bg-neutral-900 p-4 ${aberta === s.id ? "border-blue-600" : "border-neutral-800"}`}>
              <div className="flex cursor-pointer items-start justify-between gap-3" onClick={() => setAberta(aberta === s.id ? null : s.id)}>
                <div>
                  <p className="text-sm font-semibold text-white">{s.assunto}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{s.descricao}</p>
                  <p className="mt-1 text-[11px] text-neutral-600">{s.prioridade} · {s.periodo ?? "sem período"} · {fmtDateTime(s.criadoEm)}</p>
                </div>
                <span className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${STATUS_COR[s.status]}`}>{s.status}</span>
              </div>
              {aberta === s.id && (
                <div className="mt-3 border-t border-neutral-800 pt-3">
                  <div className="space-y-1.5">
                    {s.historico.map((h, i) => (
                      <p key={i} className="text-xs">
                        <span className={h.autorTipo === "FRANQUIA" ? "text-emerald-400" : "text-blue-400"}>{h.autorTipo}</span>
                        <span className="text-neutral-600"> · {fmtDateTime(h.em)}</span><br />
                        <span className="text-neutral-300">{h.texto}</span>
                      </p>
                    ))}
                  </div>
                  {!["COMPLETED", "CANCELLED"].includes(s.status) && <ResponderBox onEnviar={(t, st) => responder(s.id, t, st)} />}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

const ResponderBox: React.FC<{ onEnviar: (texto: string, status?: string) => Promise<void> }> = ({ onEnviar }) => {
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  const enviar = async (status?: string) => {
    if (!t.trim()) return;
    setBusy(true);
    try { await onEnviar(t.trim(), status); setT(""); } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 space-y-2">
      <textarea value={t} onChange={(e) => setT(e.target.value)} rows={2} placeholder="Responder ao escritório"
        className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-white" />
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => enviar("ANSWERED")} className="rounded-md border border-emerald-800 px-3 py-1 text-xs text-emerald-300 hover:bg-emerald-950 disabled:opacity-40">Responder</button>
        <button disabled={busy} onClick={() => enviar("WAITING_FRANCHISE")} className="rounded-md border border-neutral-700 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800 disabled:opacity-40">Aguardando providências</button>
        <button disabled={busy} onClick={() => enviar("COMPLETED")} className="rounded-md border border-neutral-700 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800 disabled:opacity-40">Concluir</button>
      </div>
    </div>
  );
};

export default Solicitacoes;
