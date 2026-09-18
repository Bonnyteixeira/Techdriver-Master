import React, { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import {
  EtapaIncidente, ETAPAS_INCIDENTE, Incidente, incidentesService, NivelRisco, NIVEIS_RISCO,
  Ocorrencia, ocorrenciasService,
} from "../../../../services/seguranca-risco-mock.service";
import {
  EtapaIncidenteBadge, NivelRiscoBadge, SectionCard, SegurancaPageHeader, SegurancaTopNav, TenantSelectField,
} from "../../components/shared";

const FORM_VAZIO = { tenantId: "", titulo: "", ocorrenciaId: "", classificacao: "MEDIO" as NivelRisco, descricao: "", responsavel: "" };

const IncidentesPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [incidentes, setIncidentes] = useState<Incidente[]>([]);
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [detalhe, setDetalhe] = useState<Incidente | null>(null);
  const [filtroClassificacao, setFiltroClassificacao] = useState("");
  const [filtroEtapa, setFiltroEtapa] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([incidentesService.list(rede.tenantId), ocorrenciasService.list(rede.tenantId)])
      .then(([inc, oc]) => { setIncidentes(inc); setOcorrencias(oc); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => incidentes.filter((i) => {
    if (filtroClassificacao && i.classificacao !== filtroClassificacao) return false;
    if (filtroEtapa && i.etapa !== filtroEtapa) return false;
    return true;
  }), [incidentes, filtroClassificacao, filtroEtapa]);

  const abrirNovo = () => {
    setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.titulo.trim()) return;
    setSalvando(true);
    await incidentesService.create({
      tenantId, titulo: form.titulo, ocorrenciaId: form.ocorrenciaId || null, classificacao: form.classificacao,
      etapa: "REGISTRO", descricao: form.descricao, responsavel: form.responsavel,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const avancar = async (id: string, etapa: EtapaIncidente) => {
    await incidentesService.avancarEtapa(id, etapa, user?.name ?? "Sistema");
    carregar();
    setDetalhe((d) => (d && d.id === id ? { ...d, etapa } : d));
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Gestão de Incidentes"
        subtitle="Controle formal dos incidentes da operação."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Incidente</button>}
      />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Classificação</label>
          <select value={filtroClassificacao} onChange={(e) => setFiltroClassificacao(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {NIVEIS_RISCO.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Etapa</label>
          <select value={filtroEtapa} onChange={(e) => setFiltroEtapa(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {ETAPAS_INCIDENTE.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Incidentes" description={`${filtrados.length} registro(s) encontrado(s).`} accent="#FB7185">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Título</th>
                <th className="px-4 py-2.5">Classificação</th>
                <th className="px-4 py-2.5">Responsável</th>
                <th className="px-4 py-2.5">Registrado em</th>
                <th className="px-4 py-2.5">Etapa do Fluxo</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhum incidente registrado.</td></tr>
              ) : filtrados.map((i) => (
                <tr key={i.id} onClick={() => setDetalhe(i)} className="cursor-pointer border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{i.titulo}</td>
                  <td className="px-4 py-2.5 align-middle"><NivelRiscoBadge nivel={i.classificacao} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{i.responsavel || "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(i.createdAt)}</td>
                  <td className="px-4 py-2.5 align-middle"><EtapaIncidenteBadge etapa={i.etapa} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Incidente</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título</label>
              <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Classificação</label>
              <select value={form.classificacao} onChange={(e) => setForm({ ...form, classificacao: e.target.value as NivelRisco })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {NIVEIS_RISCO.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Ocorrência Relacionada</label>
              <select value={form.ocorrenciaId} onChange={(e) => setForm({ ...form, ocorrenciaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Nenhuma</option>
                {ocorrencias.map((o) => <option key={o.id} value={o.id}>{o.numero} — {o.resumo}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Responsável</label>
              <input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea rows={3} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Registrar Incidente"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detalhe} onOpenChange={(v) => { if (!v) setDetalhe(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{detalhe?.titulo}</DialogTitle></DialogHeader>
          {detalhe && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Classificação</p>
                  <NivelRiscoBadge nivel={detalhe.classificacao} />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Responsável</p>
                  <p className="text-neutral-200">{detalhe.responsavel || "—"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Registrado em</p>
                  <p className="text-neutral-200">{fmtDateTime(detalhe.createdAt)}</p>
                </div>
              </div>
              {detalhe.descricao && (
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Descrição</p>
                  <p className="text-neutral-300">{detalhe.descricao}</p>
                </div>
              )}
              <div className="space-y-1.5 border-t border-neutral-800 pt-3">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Etapa do Fluxo</label>
                <select value={detalhe.etapa} onChange={(e) => void avancar(detalhe.id, e.target.value as EtapaIncidente)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {ETAPAS_INCIDENTE.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                </select>
              </div>
            </div>
          )}
          <DialogFooter>
            <button type="button" onClick={() => setDetalhe(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Fechar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default IncidentesPage;
