import React, { useEffect, useMemo, useState } from "react";
import { Download, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtBRL } from "../../../../lib/utils";
import { Contrato, contratosService, Empresa, empresasService, STATUS_CONTRATO, StatusContrato } from "../../../../services/corporativo-mock.service";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatusContratoBadge, TenantSelectField, exportarCsv } from "../../components/shared";

const FORM_VAZIO = {
  tenantId: "", empresaId: "", numero: "", dataInicial: new Date().toISOString().slice(0, 10),
  dataFinal: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10),
  valorContratado: 0, observacoes: "", arquivos: "", status: "ATIVO" as StatusContrato,
};

function statusVencido(c: Contrato): StatusContrato {
  if (c.status === "ENCERRADO" || c.status === "SUSPENSO") return c.status;
  return new Date(c.dataFinal).getTime() < Date.now() ? "VENCIDO" : c.status;
}

const ContratosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Contrato | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroStatus, setFiltroStatus] = useState<StatusContrato | "">("");

  const carregar = () => {
    setLoading(true);
    Promise.all([contratosService.list(rede.tenantId), empresasService.list(rede.tenantId)])
      .then(([c, e]) => { setContratos(c); setEmpresas(e); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => {
    const comStatusReal = contratos.map((c) => ({ ...c, status: statusVencido(c) }));
    return filtroStatus ? comStatusReal.filter((c) => c.status === filtroStatus) : comStatusReal;
  }, [contratos, filtroStatus]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "", empresaId: empresas[0]?.id ?? "" }); setModalAberto(true); };
  const abrirEdicao = (c: Contrato) => {
    setEditando(c);
    setForm({ tenantId: c.tenantId, empresaId: c.empresaId, numero: c.numero, dataInicial: c.dataInicial.slice(0, 10), dataFinal: c.dataFinal.slice(0, 10), valorContratado: c.valorContratado, observacoes: c.observacoes, arquivos: c.arquivos.join("\n"), status: c.status });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const empresa = empresas.find((e) => e.id === form.empresaId);
    if (!tenantId || !form.numero.trim() || !empresa) return;
    setSalvando(true);
    const payload = {
      tenantId, empresaId: empresa.id, empresaNome: empresa.nomeFantasia, numero: form.numero, dataInicial: form.dataInicial,
      dataFinal: form.dataFinal, valorContratado: Number(form.valorContratado) || 0, observacoes: form.observacoes,
      arquivos: form.arquivos.split("\n").map((s) => s.trim()).filter(Boolean), status: form.status,
    };
    if (editando) await contratosService.update(editando.id, payload, user?.name ?? "Sistema");
    else await contratosService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (c: Contrato) => { await contratosService.remove(c.id, user?.name ?? "Sistema"); carregar(); };

  const exportar = () => {
    const header = ["Número", "Empresa", "Início", "Fim", "Valor", "Status"];
    const rows = filtrados.map((c) => [c.numero, c.empresaNome, c.dataInicial.slice(0, 10), c.dataFinal.slice(0, 10), fmtBRL(c.valorContratado), c.status]);
    exportarCsv("contratos-corporativo", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader
        title="Contratos"
        subtitle="Gestão de contratos corporativos."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} disabled={empresas.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Plus size={16} /> Novo Contrato</button>
          </>
        }
      />
      <CorporativoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as StatusContrato | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {STATUS_CONTRATO.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Contratos" description={`${filtrados.length} contrato(s) encontrado(s).`} accent="#FBBF24">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Número</th>
                <th className="px-4 py-2.5">Empresa</th>
                <th className="px-4 py-2.5">Período</th>
                <th className="px-4 py-2.5">Valor</th>
                <th className="px-4 py-2.5">Anexos</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum contrato cadastrado.</td></tr>
              ) : filtrados.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs text-[#3C82FF]">{c.numero}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{c.empresaNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(c.dataInicial).toLocaleDateString("pt-BR")} — {new Date(c.dataFinal).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-emerald-400">{fmtBRL(c.valorContratado)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.arquivos.length > 0 ? <span className="inline-flex items-center gap-1"><FileText size={12} /> {c.arquivos.length}</span> : "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusContratoBadge status={c.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      <button onClick={() => abrirEdicao(c)} title="Editar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={13} /></button>
                      <button onClick={() => void remover(c)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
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
          <DialogHeader><DialogTitle>{editando ? "Editar Contrato" : "Novo Contrato"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Empresa</label>
              <select value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
              </select>
            </div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Número</label><input value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Inicial</label><input type="date" value={form.dataInicial} onChange={(e) => setForm({ ...form, dataInicial: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Final</label><input type="date" value={form.dataFinal} onChange={(e) => setForm({ ...form, dataFinal: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor Contratado (R$)</label><input type="number" min={0} step="0.01" value={form.valorContratado} onChange={(e) => setForm({ ...form, valorContratado: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusContrato })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {STATUS_CONTRATO.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label><textarea rows={2} value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="sm:col-span-2 space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Contrato Assinado / Aditivos / Documentos (uma URL por linha)</label><textarea rows={2} value={form.arquivos} onChange={(e) => setForm({ ...form, arquivos: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.numero.trim() || !form.empresaId || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Contrato"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ContratosPage;
