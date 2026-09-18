import React, { useEffect, useState } from "react";
import { usePortal } from "../PortalContext";
import { portalContabilService, SolicitacaoPortal } from "../../../services/portal-contabil.service";
import { Badge, Card, Empty, ErrorBox, Loading, PageTitle, SemFranquia } from "../ui";

const Solicitacoes: React.FC = () => {
  const { atual, franquias, ano, mes, carregando: ctxLoad, pode } = usePortal();
  const [lista, setLista] = useState<SolicitacaoPortal[]>([]);
  const [sel, setSel] = useState<SolicitacaoPortal | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState({ assunto: "", descricao: "", prioridade: "NORMAL" });
  const [enviando, setEnviando] = useState(false);

  const carregar = () => {
    if (!atual) return;
    setLoading(true); setErro(null);
    portalContabilService.solicitacoes(atual.tenantId)
      .then(setLista)
      .catch((e) => setErro(e?.response?.data?.message ?? "Sem permissão para solicitações nesta franquia."))
      .finally(() => setLoading(false));
  };
  useEffect(carregar, [atual]);

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!atual || form.assunto.trim().length < 3 || form.descricao.trim().length < 3) return;
    setEnviando(true);
    try {
      await portalContabilService.criarSolicitacao(atual.tenantId, { ...form, periodo: `${ano}-${String(mes).padStart(2, "0")}` });
      setForm({ assunto: "", descricao: "", prioridade: "NORMAL" });
      carregar();
    } catch (err) {
      alert((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Falha ao criar.");
    } finally { setEnviando(false); }
  };

  const comentar = async (texto: string, concluir?: boolean) => {
    if (!atual || !sel) return;
    const atualizada = await portalContabilService.comentarSolicitacao(atual.tenantId, sel.id, { texto, concluir });
    setSel(atualizada); carregar();
  };

  if (ctxLoad) return <Loading />;
  if (franquias.length === 0) return <><PageTitle title="Solicitações" /><SemFranquia /></>;
  const podeCriar = pode("solicitacoes", "create");

  return (
    <>
      <PageTitle title="Solicitações" subtitle={`${atual?.nome ?? ""} — peça documentos e informações à franquia e acompanhe o andamento.`} />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card accent="#3C82FF">
          <p className="mb-2 text-sm font-semibold text-white">Nova solicitação</p>
          {!podeCriar && <p className="text-xs text-amber-400">Seu usuário não tem permissão para criar solicitações nesta franquia.</p>}
          <form onSubmit={criar} className="space-y-2">
            <input value={form.assunto} onChange={(e) => setForm({ ...form, assunto: e.target.value })} placeholder="Assunto" disabled={!podeCriar}
              className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white disabled:opacity-40" />
            <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Descreva o que precisa" rows={4} disabled={!podeCriar}
              className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white disabled:opacity-40" />
            <select value={form.prioridade} onChange={(e) => setForm({ ...form, prioridade: e.target.value })} disabled={!podeCriar}
              className="rounded-md border border-neutral-700 bg-neutral-950 px-2 py-2 text-sm text-white disabled:opacity-40">
              {["BAIXA", "NORMAL", "ALTA", "URGENTE"].map((p) => <option key={p}>{p}</option>)}
            </select>
            <button disabled={!podeCriar || enviando} className="w-full rounded-md bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-40">
              {enviando ? "Enviando…" : "Abrir solicitação"}
            </button>
          </form>
        </Card>

        <div>
          {loading && <Loading />}
          {erro && <ErrorBox>{erro}</ErrorBox>}
          {!loading && !erro && (lista.length === 0 ? <Empty>Nenhuma solicitação.</Empty> : (
            <div className="space-y-2">
              {lista.map((s) => (
                <Card key={s.id} className={`cursor-pointer ${sel?.id === s.id ? "ring-1 ring-blue-500" : ""}`} accent={sel?.id === s.id ? "#3C82FF" : undefined}>
                  <div onClick={() => setSel(sel?.id === s.id ? null : s)}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-white">{s.assunto}</p>
                      <Badge>{s.status}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{s.descricao}</p>
                    <p className="mt-1 text-[11px] text-neutral-600">{s.prioridade} · {new Date(s.criadoEm).toLocaleString("pt-BR")}</p>
                  </div>
                  {sel?.id === s.id && (
                    <div className="mt-3 border-t border-neutral-800 pt-3">
                      <div className="space-y-1.5">
                        {s.historico.map((h, i) => (
                          <p key={i} className="text-xs"><span className={h.autorTipo === "FRANQUIA" ? "text-emerald-400" : "text-blue-400"}>{h.autorTipo}</span>
                            <span className="text-neutral-600"> · {new Date(h.em).toLocaleString("pt-BR")}</span><br />
                            <span className="text-neutral-300">{h.texto}</span></p>
                        ))}
                      </div>
                      {podeCriar && !["COMPLETED", "CANCELLED"].includes(s.status) && (
                        <ComentarBox onEnviar={comentar} />
                      )}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

const ComentarBox: React.FC<{ onEnviar: (t: string, c?: boolean) => Promise<void> }> = ({ onEnviar }) => {
  const [t, setT] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (concluir?: boolean) => {
    if (!t.trim()) return;
    setBusy(true);
    try { await onEnviar(t.trim(), concluir); setT(""); } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 space-y-2">
      <textarea value={t} onChange={(e) => setT(e.target.value)} rows={2} placeholder="Responder / comentar" className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-white" />
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => send(false)} className="rounded-md border border-neutral-700 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800 disabled:opacity-40">Comentar</button>
        <button disabled={busy} onClick={() => send(true)} className="rounded-md border border-emerald-800 px-3 py-1 text-xs text-emerald-300 hover:bg-emerald-950 disabled:opacity-40">Comentar e concluir</button>
      </div>
    </div>
  );
};

export default Solicitacoes;
