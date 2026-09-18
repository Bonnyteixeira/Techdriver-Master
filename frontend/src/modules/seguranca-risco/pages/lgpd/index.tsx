import React, { useEffect, useState } from "react";
import { Download, ShieldOff, Plus, X } from "lucide-react";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { SegurancaPageHeader, SegurancaTopNav, SectionCard, TenantSelectField } from "../../components/shared";
import { lgpdService, LgpdRequest, LgpdRequestStatus, LgpdRequestType, LGPD_REQUEST_TYPES } from "../../../../services/lgpd.service";

// GATE FINAL (Zero Ressalvas) — ressalva 02: máquina de estados formal no
// backend (LgpdService.LGPD_TRANSICOES) — PENDENTE → EM_ANDAMENTO → APROVADO
// → CONCLUIDO, com RECUSADO possível a qualquer momento antes de CONCLUIDO.
// Exportar/Anonimizar agora só funcionam a partir de APROVADO (o backend
// devolve 409 fora disso) — por isso o passo extra "Aprovar".
const STATUS_CFG: Record<LgpdRequestStatus, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  EM_ANDAMENTO: { label: "Em Andamento", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  APROVADO: { label: "Aprovado", cls: "text-violet-300 bg-violet-500/10 border-violet-800/40" },
  CONCLUIDO: { label: "Concluído", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  RECUSADO: { label: "Recusado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

const LgpdPage: React.FC = () => {
  const rede = useRedeVisao();
  const [pedidos, setPedidos] = useState<LgpdRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [processando, setProcessando] = useState<string | null>(null);
  const [exportado, setExportado] = useState<{ id: string; json: string } | null>(null);

  const [novoUserId, setNovoUserId] = useState("");
  const [novoTenantId, setNovoTenantId] = useState(rede.isMaster ? "" : (rede.tenantId ?? ""));
  const [novoTipo, setNovoTipo] = useState<LgpdRequestType>("ACESSO");
  const [novaDescricao, setNovaDescricao] = useState("");
  const [criando, setCriando] = useState(false);

  const carregar = () => {
    setLoading(true);
    lgpdService.listar(rede.tenantId).then((r) => setPedidos(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => { carregar(); }, [rede.tenantId]);

  const criarSolicitacao = async () => {
    if (!novoUserId.trim()) return;
    setCriando(true);
    try {
      await lgpdService.criar({ userId: novoUserId.trim(), tenantId: novoTenantId || undefined, requestType: novoTipo, description: novaDescricao || undefined });
      setNovoUserId(""); setNovaDescricao("");
      setMostrarForm(false);
      carregar();
    } finally {
      setCriando(false);
    }
  };

  const marcarStatus = async (id: string, status: LgpdRequestStatus) => {
    setProcessando(id);
    try {
      await lgpdService.atualizarStatus(id, status);
      carregar();
    } finally {
      setProcessando(null);
    }
  };

  const exportarDados = async (id: string) => {
    setProcessando(id);
    try {
      const dados = await lgpdService.exportar(id);
      setExportado({ id, json: JSON.stringify(dados, null, 2) });
      carregar();
    } finally {
      setProcessando(null);
    }
  };

  const anonimizar = async (id: string) => {
    if (!window.confirm("Confirma a anonimização definitiva dos dados deste titular? Esta ação não pode ser desfeita.")) return;
    setProcessando(id);
    try {
      await lgpdService.anonimizar(id);
      carregar();
    } finally {
      setProcessando(null);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Solicitações LGPD"
        subtitle="Direitos dos titulares — acesso, correção, portabilidade, revogação e exclusão de dados pessoais."
        actions={
          <button onClick={() => setMostrarForm((v) => !v)} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            {mostrarForm ? <X size={15} /> : <Plus size={15} />} {mostrarForm ? "Cancelar" : "Registrar Solicitação"}
          </button>
        }
      />
      <SegurancaTopNav />

      {mostrarForm && (
        <SectionCard title="Nova Solicitação" description="Registre uma solicitação recebida de um titular (usuário administrativo, motorista ou passageiro) por outro canal — telefone, e-mail, etc." accent="#A855F7">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">ID do Titular</label>
              <input value={novoUserId} onChange={(e) => setNovoUserId(e.target.value)} placeholder="UUID do usuário/motorista/passageiro" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <TenantSelectField tenantId={novoTenantId} onChange={setNovoTenantId} />
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Solicitação</label>
              <select value={novoTipo} onChange={(e) => setNovoTipo(e.target.value as LgpdRequestType)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {LGPD_REQUEST_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição (opcional)</label>
              <input value={novaDescricao} onChange={(e) => setNovaDescricao(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <button onClick={() => void criarSolicitacao()} disabled={criando || !novoUserId.trim()} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
            {criando ? "Registrando..." : "Registrar"}
          </button>
        </SectionCard>
      )}

      {exportado && (
        <SectionCard title="Dados Exportados" description={`Solicitação ${exportado.id} — portabilidade concluída.`} actions={<button onClick={() => setExportado(null)} className="text-xs text-neutral-400 hover:text-white">Fechar</button>} accent="#34D399">
          <pre className="max-h-96 overflow-auto rounded-lg border border-neutral-800 bg-neutral-950 p-3 text-xs text-neutral-300">{exportado.json}</pre>
        </SectionCard>
      )}

      <SectionCard title="Solicitações Registradas" accent="#0055FF">
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : pedidos.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">Nenhuma solicitação registrada.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-950 text-xs uppercase tracking-[0.1em] text-neutral-400">
                <tr>
                  <th className="px-4 py-2.5">Titular</th>
                  <th className="px-4 py-2.5">Tipo</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Registrada em</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {pedidos.map((p) => (
                  <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-800/40">
                    <td className="px-4 py-2.5 font-mono text-xs text-neutral-300">{p.userId}</td>
                    <td className="px-4 py-2.5 text-neutral-300">{LGPD_REQUEST_TYPES.find((t) => t.value === p.requestType)?.label ?? p.requestType}</td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[p.status].cls}`}>{STATUS_CFG[p.status].label}</span>
                    </td>
                    <td className="px-4 py-2.5 text-neutral-400">{new Date(p.createdAt).toLocaleString("pt-BR")}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {p.status === "PENDENTE" && (
                          <button onClick={() => void marcarStatus(p.id, "EM_ANDAMENTO")} disabled={processando === p.id} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50">Iniciar</button>
                        )}
                        {p.status === "EM_ANDAMENTO" && (
                          <button onClick={() => void marcarStatus(p.id, "APROVADO")} disabled={processando === p.id} className="rounded-lg border border-violet-800/40 bg-violet-500/10 px-2.5 py-1 text-xs font-semibold text-violet-300 transition hover:bg-violet-500/20 disabled:opacity-50">Aprovar</button>
                        )}
                        {p.status === "APROVADO" && (p.requestType === "ACESSO" || p.requestType === "PORTABILIDADE" || p.requestType === "CONFIRMACAO") && (
                          <button onClick={() => void exportarDados(p.id)} disabled={processando === p.id} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50"><Download size={12} /> Exportar</button>
                        )}
                        {p.status === "APROVADO" && p.requestType === "EXCLUSAO" && (
                          <button onClick={() => void anonimizar(p.id)} disabled={processando === p.id} className="inline-flex items-center gap-1 rounded-lg border border-red-800/40 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"><ShieldOff size={12} /> Anonimizar</button>
                        )}
                        {p.status === "APROVADO" && p.requestType !== "EXCLUSAO" && p.requestType !== "ACESSO" && p.requestType !== "PORTABILIDADE" && p.requestType !== "CONFIRMACAO" && (
                          <button onClick={() => void marcarStatus(p.id, "CONCLUIDO")} disabled={processando === p.id} className="rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50">Concluir</button>
                        )}
                        {p.status !== "CONCLUIDO" && p.status !== "RECUSADO" && (
                          <button onClick={() => void marcarStatus(p.id, "RECUSADO")} disabled={processando === p.id} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-400 transition hover:bg-neutral-700 disabled:opacity-50">Recusar</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default LgpdPage;
