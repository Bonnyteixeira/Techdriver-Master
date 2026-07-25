import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import {
  Campanha, campanhasService, PUBLICOS_CAMPANHA, PublicoCampanha, STATUS_CAMPANHA, StatusCampanha,
  TIPOS_CAMPANHA, TipoCampanha,
} from "../../../../services/marketing-mock.service";
import {
  exportarCsv, MarketingPageHeader, MarketingTopNav, SectionCard, StatusCampanhaBadge, TenantSelectField,
} from "../../components/shared";

const FORM_VAZIO = {
  tenantId: "", nome: "", codigoInterno: "", descricao: "", objetivo: "",
  dataInicial: new Date().toISOString().slice(0, 10), dataFinal: "",
  tipo: "AQUISICAO" as TipoCampanha, publico: "TODOS" as PublicoCampanha, status: "RASCUNHO" as StatusCampanha,
  receitaGerada: 0, conversoes: 0,
};

const CampanhasPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [campanhas, setCampanhas] = useState<Campanha[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");

  const carregar = () => {
    setLoading(true);
    campanhasService.list(rede.tenantId).then(setCampanhas).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtradas = useMemo(() => campanhas.filter((c) => {
    if (filtroTipo && c.tipo !== filtroTipo) return false;
    if (filtroStatus && c.status !== filtroStatus) return false;
    return true;
  }), [campanhas, filtroTipo, filtroStatus]);

  const abrirNova = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim()) return;
    setSalvando(true);
    await campanhasService.create({
      tenantId, nome: form.nome, codigoInterno: form.codigoInterno, descricao: form.descricao, objetivo: form.objetivo,
      dataInicial: form.dataInicial, dataFinal: form.dataFinal, tipo: form.tipo, publico: form.publico, status: form.status,
      receitaGerada: Number(form.receitaGerada) || 0, conversoes: Number(form.conversoes) || 0,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const mudarStatus = async (id: string, status: StatusCampanha) => {
    await campanhasService.update(id, { status }, user?.name ?? "Sistema");
    carregar();
  };

  const atualizarResultado = async (c: Campanha, receitaGerada: number, conversoes: number) => {
    await campanhasService.update(c.id, { receitaGerada, conversoes }, user?.name ?? "Sistema");
    carregar();
  };

  const exportar = () => {
    const header = ["Nome", "Tipo", "Público", "Status", "Início", "Fim", "Receita Gerada", "Conversões"];
    const rows = filtradas.map((c) => [c.nome, TIPOS_CAMPANHA.find((t) => t.value === c.tipo)?.label ?? c.tipo, PUBLICOS_CAMPANHA.find((p) => p.value === c.publico)?.label ?? c.publico, c.status, c.dataInicial, c.dataFinal, c.receitaGerada, c.conversoes]);
    exportarCsv("campanhas-marketing", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Campanhas"
        subtitle="Cadastro e acompanhamento de campanhas de marketing da rede."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNova} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Campanha</button>
          </>
        }
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo</label>
          <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {TIPOS_CAMPANHA.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {STATUS_CAMPANHA.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Campanhas" description={`${filtradas.length} campanha(s) encontrada(s).`} helpKey="marketing_promocoes.campanhas">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Campanha</th>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Público</th>
                <th className="px-4 py-2.5">Período</th>
                <th className="px-4 py-2.5">Receita</th>
                <th className="px-4 py-2.5">Conversões</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma campanha cadastrada.</td></tr>
              ) : filtradas.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle">
                    <p className="font-semibold text-white">{c.nome}</p>
                    <p className="text-xs text-neutral-500">{c.codigoInterno}</p>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{TIPOS_CAMPANHA.find((t) => t.value === c.tipo)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{PUBLICOS_CAMPANHA.find((p) => p.value === c.publico)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400 text-xs">{fmtDateTime(c.dataInicial)}{c.dataFinal ? ` — ${fmtDateTime(c.dataFinal)}` : ""}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <input
                      type="number" min={0} defaultValue={c.receitaGerada}
                      onBlur={(e) => void atualizarResultado(c, Number(e.target.value) || 0, c.conversoes)}
                      className="w-24 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500"
                    />
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <input
                      type="number" min={0} defaultValue={c.conversoes}
                      onBlur={(e) => void atualizarResultado(c, c.receitaGerada, Number(e.target.value) || 0)}
                      className="w-20 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500"
                    />
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center gap-2">
                      <StatusCampanhaBadge status={c.status} />
                      <select value={c.status} onChange={(e) => void mudarStatus(c.id, e.target.value as StatusCampanha)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500">
                        {STATUS_CAMPANHA.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>Nova Campanha</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Gerais</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome da Campanha</label>
                  <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Código Interno</label>
                  <input value={form.codigoInterno} onChange={(e) => setForm({ ...form, codigoInterno: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="sm:col-span-2 space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
                  <textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="sm:col-span-2 space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Objetivo</label>
                  <input value={form.objetivo} onChange={(e) => setForm({ ...form, objetivo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Inicial</label>
                  <input type="date" value={form.dataInicial} onChange={(e) => setForm({ ...form, dataInicial: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Final</label>
                  <input type="date" value={form.dataFinal} onChange={(e) => setForm({ ...form, dataFinal: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoCampanha })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {TIPOS_CAMPANHA.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Público</label>
                <select value={form.publico} onChange={(e) => setForm({ ...form, publico: e.target.value as PublicoCampanha })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {PUBLICOS_CAMPANHA.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusCampanha })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {STATUS_CAMPANHA.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Criar Campanha"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CampanhasPage;
