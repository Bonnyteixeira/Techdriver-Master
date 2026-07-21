import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtBRL } from "../../../../lib/utils";
import {
  Empresa, empresasService, Fatura, faturasService, STATUS_FATURA, StatusFatura, TipoFechamento,
} from "../../../../services/corporativo-mock.service";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatTile, StatusFaturaBadge, TenantSelectField, exportarCsv } from "../../components/shared";

const TIPOS_FECHAMENTO: { value: TipoFechamento; label: string }[] = [
  { value: "MENSAL", label: "Mensal" }, { value: "QUINZENAL", label: "Quinzenal" }, { value: "SEMANAL", label: "Semanal" },
];

const FORM_VAZIO = {
  tenantId: "", empresaId: "", periodoInicio: new Date(new Date().setDate(1)).toISOString().slice(0, 10),
  periodoFim: new Date().toISOString().slice(0, 10), tipoFechamento: "MENSAL" as TipoFechamento, valor: 0, status: "ABERTA" as StatusFatura,
};

const FaturamentoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [faturas, setFaturas] = useState<Fatura[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroStatus, setFiltroStatus] = useState<StatusFatura | "">("");

  const carregar = () => {
    setLoading(true);
    Promise.all([faturasService.list(rede.tenantId), empresasService.list(rede.tenantId)])
      .then(([f, e]) => { setFaturas(f); setEmpresas(e); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtradas = useMemo(() => filtroStatus ? faturas.filter((f) => f.status === filtroStatus) : faturas, [faturas, filtroStatus]);

  const totalAberto = faturas.filter((f) => f.status === "ABERTA" || f.status === "EMITIDA").reduce((acc, f) => acc + f.valor, 0);
  const totalPago = faturas.filter((f) => f.status === "PAGA").reduce((acc, f) => acc + f.valor, 0);
  const totalAtrasado = faturas.filter((f) => f.status === "ATRASADA").reduce((acc, f) => acc + f.valor, 0);

  const abrirNova = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "", empresaId: empresas[0]?.id ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const empresa = empresas.find((e) => e.id === form.empresaId);
    if (!tenantId || !empresa) return;
    setSalvando(true);
    await faturasService.create({
      tenantId, empresaId: empresa.id, empresaNome: empresa.nomeFantasia, periodoInicio: form.periodoInicio, periodoFim: form.periodoFim,
      tipoFechamento: form.tipoFechamento, valor: Number(form.valor) || 0, status: form.status,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const mudarStatus = async (id: string, status: StatusFatura) => {
    await faturasService.updateStatus(id, status, user?.name ?? "Sistema");
    carregar();
  };

  const exportar = () => {
    const header = ["Número", "Empresa", "Período", "Fechamento", "Valor", "Status"];
    const rows = filtradas.map((f) => [f.numero, f.empresaNome, `${f.periodoInicio.slice(0, 10)} - ${f.periodoFim.slice(0, 10)}`, f.tipoFechamento, fmtBRL(f.valor), f.status]);
    exportarCsv("faturamento-corporativo", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader
        title="Faturamento"
        subtitle="Fechamentos e faturas por empresa conveniada."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNova} disabled={empresas.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Plus size={16} /> Nova Fatura</button>
          </>
        }
      />
      <CorporativoTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile icon={<span />} label="Em Aberto" value={loading ? "—" : fmtBRL(totalAberto)} accent="text-sky-400" />
        <StatTile icon={<span />} label="Pago" value={loading ? "—" : fmtBRL(totalPago)} accent="text-emerald-400" />
        <StatTile icon={<span />} label="Atrasado" value={loading ? "—" : fmtBRL(totalAtrasado)} accent="text-red-400" />
      </div>

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as StatusFatura | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {STATUS_FATURA.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Faturas" description={`${filtradas.length} fatura(s) encontrada(s).`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Número</th>
                <th className="px-4 py-2.5">Empresa</th>
                <th className="px-4 py-2.5">Período</th>
                <th className="px-4 py-2.5">Valor</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma fatura cadastrada.</td></tr>
              ) : filtradas.map((f) => (
                <tr key={f.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs text-[#3C82FF]">{f.numero}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{f.empresaNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(f.periodoInicio).toLocaleDateString("pt-BR")} — {new Date(f.periodoFim).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-emerald-400">{fmtBRL(f.valor)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center gap-2">
                      <StatusFaturaBadge status={f.status} />
                      <select value={f.status} onChange={(e) => void mudarStatus(f.id, e.target.value as StatusFatura)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500">
                        {STATUS_FATURA.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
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
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Fatura</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Empresa</label>
              <select value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Fechamento</label>
              <select value={form.tipoFechamento} onChange={(e) => setForm({ ...form, tipoFechamento: e.target.value as TipoFechamento })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS_FECHAMENTO.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Período Início</label><input type="date" value={form.periodoInicio} onChange={(e) => setForm({ ...form, periodoInicio: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Período Fim</label><input type="date" value={form.periodoFim} onChange={(e) => setForm({ ...form, periodoFim: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor (R$)</label><input type="number" min={0} step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.empresaId || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Criar Fatura"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FaturamentoPage;
