import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import {
  AlvoRisco, Fraude, fraudesService, NivelRisco, NIVEIS_RISCO, StatusFraude, TIPOS_FRAUDE, TipoFraude,
} from "../../../../services/seguranca-risco-mock.service";
import {
  exportarCsv, NivelRiscoBadge, SectionCard, SegurancaPageHeader, SegurancaTopNav, StatusFraudeBadge, TenantSelectField,
} from "../../components/shared";

const STATUS_OPCOES: { value: StatusFraude; label: string }[] = [
  { value: "ABERTA", label: "Aberta" }, { value: "EM_ANALISE", label: "Em Análise" },
  { value: "CONFIRMADA", label: "Confirmada" }, { value: "DESCARTADA", label: "Descartada" },
];

const ALVO_OPCOES: { value: AlvoRisco | "OPERACIONAL"; label: string }[] = [
  { value: "MOTORISTA", label: "Motorista" }, { value: "PASSAGEIRO", label: "Passageiro" },
  { value: "VEICULO", label: "Veículo" }, { value: "OPERACIONAL", label: "Operacional" },
];

const FORM_VAZIO = {
  tenantId: "", tipo: "PIX_SUSPEITO" as TipoFraude, nivelRisco: "MEDIO" as NivelRisco, alvoTipo: "OPERACIONAL" as AlvoRisco | "OPERACIONAL",
  alvoId: "", alvoNome: "", descricao: "", detectadoEm: new Date().toISOString().slice(0, 10),
};

const FraudesPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [fraudes, setFraudes] = useState<Fraude[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [detalhe, setDetalhe] = useState<Fraude | null>(null);
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroNivel, setFiltroNivel] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");

  const carregar = () => {
    setLoading(true);
    fraudesService.list(rede.tenantId).then(setFraudes).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtradas = useMemo(() => fraudes.filter((f) => {
    if (filtroTipo && f.tipo !== filtroTipo) return false;
    if (filtroNivel && f.nivelRisco !== filtroNivel) return false;
    if (filtroStatus && f.status !== filtroStatus) return false;
    return true;
  }), [fraudes, filtroTipo, filtroNivel, filtroStatus]);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.alvoNome.trim()) return;
    setSalvando(true);
    await fraudesService.create({
      tenantId, tipo: form.tipo, nivelRisco: form.nivelRisco, status: "ABERTA",
      alvoTipo: form.alvoTipo, alvoId: form.alvoId || null, alvoNome: form.alvoNome,
      descricao: form.descricao, detectadoEm: form.detectadoEm,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const mudarStatus = async (id: string, status: StatusFraude) => {
    await fraudesService.updateStatus(id, status, user?.name ?? "Sistema");
    carregar();
    setDetalhe((d) => (d && d.id === id ? { ...d, status } : d));
  };

  const exportar = () => {
    const header = ["Tipo", "Nível de Risco", "Status", "Alvo", "Detectado em"];
    const rows = filtradas.map((f) => [TIPOS_FRAUDE.find((t) => t.value === f.tipo)?.label ?? f.tipo, f.nivelRisco, f.status, f.alvoNome, f.detectadoEm]);
    exportarCsv("fraudes-seguranca", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Central de Fraudes"
        subtitle="Motor de prevenção e monitoramento de fraudes da rede."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Registrar Fraude</button>
          </>
        }
      />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo</label>
          <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {TIPOS_FRAUDE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Nível de Risco</label>
          <select value={filtroNivel} onChange={(e) => setFiltroNivel(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {NIVEIS_RISCO.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {STATUS_OPCOES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Fraudes" description={`${filtradas.length} registro(s) encontrado(s).`} accent="#FB7185">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Alvo</th>
                <th className="px-4 py-2.5">Nível de Risco</th>
                <th className="px-4 py-2.5">Detectado em</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma fraude registrada.</td></tr>
              ) : filtradas.map((f) => (
                <tr key={f.id} onClick={() => setDetalhe(f)} className="cursor-pointer border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{TIPOS_FRAUDE.find((t) => t.value === f.tipo)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{f.alvoNome}</td>
                  <td className="px-4 py-2.5 align-middle"><NivelRiscoBadge nivel={f.nivelRisco} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(f.createdAt)}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusFraudeBadge status={f.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar Fraude</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Monitoramento</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoFraude })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS_FRAUDE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nível de Risco</label>
              <select value={form.nivelRisco} onChange={(e) => setForm({ ...form, nivelRisco: e.target.value as NivelRisco })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {NIVEIS_RISCO.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Alvo</label>
              <select value={form.alvoTipo} onChange={(e) => setForm({ ...form, alvoTipo: e.target.value as AlvoRisco | "OPERACIONAL" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {ALVO_OPCOES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome do Alvo</label>
              <input value={form.alvoNome} onChange={(e) => setForm({ ...form, alvoNome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Detectado em</label>
              <input type="date" value={form.detectadoEm} onChange={(e) => setForm({ ...form, detectadoEm: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea rows={3} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.alvoNome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition disabled:opacity-50">{salvando ? "Salvando..." : "Registrar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detalhe} onOpenChange={(v) => { if (!v) setDetalhe(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{detalhe && TIPOS_FRAUDE.find((t) => t.value === detalhe.tipo)?.label}</DialogTitle></DialogHeader>
          {detalhe && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Alvo</p>
                  <p className="text-neutral-200">{detalhe.alvoNome} ({ALVO_OPCOES.find((a) => a.value === detalhe.alvoTipo)?.label})</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Nível de Risco</p>
                  <NivelRiscoBadge nivel={detalhe.nivelRisco} />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Detectado em</p>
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
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                <select value={detalhe.status} onChange={(e) => void mudarStatus(detalhe.id, e.target.value as StatusFraude)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {STATUS_OPCOES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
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

export default FraudesPage;
