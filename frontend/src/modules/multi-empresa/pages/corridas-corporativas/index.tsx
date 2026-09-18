import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import {
  centrosCustoService, CentroCusto, CorridaCorporativa, corridasCorporativasService, Empresa, empresasService,
  FuncionarioCorporativo, funcionariosCorporativosService, StatusCorridaCorporativa,
} from "../../../../services/corporativo-mock.service";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatusCorridaCorporativaBadge, TenantSelectField, exportarCsv } from "../../components/shared";

const CATEGORIAS = ["Econômico", "Executivo", "SUV", "Black", "Van", "Moto"];

const FORM_VAZIO = {
  tenantId: "", empresaId: "", funcionarioId: "", data: new Date().toISOString().slice(0, 16), origem: "", destino: "",
  categoria: CATEGORIAS[0], valor: 0, centroCustoId: "", status: "SOLICITADA" as StatusCorridaCorporativa,
};

const CorridasCorporativasPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [corridas, setCorridas] = useState<CorridaCorporativa[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [funcionarios, setFuncionarios] = useState<FuncionarioCorporativo[]>([]);
  const [centrosCusto, setCentrosCusto] = useState<CentroCusto[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroEmpresa, setFiltroEmpresa] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<StatusCorridaCorporativa | "">("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      corridasCorporativasService.list(rede.tenantId), empresasService.list(rede.tenantId),
      funcionariosCorporativosService.list(rede.tenantId), centrosCustoService.list(rede.tenantId),
    ]).then(([c, e, f, cc]) => { setCorridas(c); setEmpresas(e); setFuncionarios(f); setCentrosCusto(cc); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtradas = useMemo(() => corridas.filter((c) => {
    if (filtroEmpresa && c.empresaId !== filtroEmpresa) return false;
    if (filtroStatus && c.status !== filtroStatus) return false;
    return true;
  }), [corridas, filtroEmpresa, filtroStatus]);

  const funcionariosDaEmpresa = useMemo(() => funcionarios.filter((f) => f.empresaId === form.empresaId), [funcionarios, form.empresaId]);
  const centrosDaEmpresa = useMemo(() => centrosCusto.filter((c) => c.empresaId === form.empresaId), [centrosCusto, form.empresaId]);

  const abrirNova = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "", empresaId: empresas[0]?.id ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const empresa = empresas.find((e) => e.id === form.empresaId);
    const funcionario = funcionarios.find((f) => f.id === form.funcionarioId);
    const centroCusto = centrosCusto.find((c) => c.id === form.centroCustoId);
    if (!tenantId || !empresa || !funcionario || !form.origem.trim() || !form.destino.trim()) return;
    setSalvando(true);
    await corridasCorporativasService.create({
      tenantId, empresaId: empresa.id, empresaNome: empresa.nomeFantasia, funcionarioId: funcionario.id, funcionarioNome: funcionario.nome,
      data: form.data, origem: form.origem, destino: form.destino, categoria: form.categoria, valor: Number(form.valor) || 0,
      centroCustoId: form.centroCustoId, centroCustoNome: centroCusto?.nome ?? "", status: form.status,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const mudarStatus = async (id: string, status: StatusCorridaCorporativa) => {
    await corridasCorporativasService.updateStatus(id, status, user?.name ?? "Sistema");
    carregar();
  };

  const exportar = () => {
    const header = ["Data", "Empresa", "Funcionário", "Origem", "Destino", "Categoria", "Valor", "Centro de Custo", "Status"];
    const rows = filtradas.map((c) => [fmtDateTime(c.data), c.empresaNome, c.funcionarioNome, c.origem, c.destino, c.categoria, fmtBRL(c.valor), c.centroCustoNome, c.status]);
    exportarCsv("corridas-corporativas", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader
        title="Corridas Corporativas"
        subtitle="Registro completo das corridas realizadas dentro dos convênios corporativos."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNova} disabled={empresas.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Plus size={16} /> Nova Corrida</button>
          </>
        }
      />
      <CorporativoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Empresa</label>
          <select value={filtroEmpresa} onChange={(e) => setFiltroEmpresa(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as StatusCorridaCorporativa | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            <option value="SOLICITADA">Solicitada</option>
            <option value="EM_ANDAMENTO">Em Andamento</option>
            <option value="CONCLUIDA">Concluída</option>
            <option value="CANCELADA">Cancelada</option>
          </select>
        </div>
      </div>

      <SectionCard title="Corridas" description={`${filtradas.length} corrida(s) encontrada(s).`} accent="#C084FC">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Data</th>
                <th className="px-4 py-2.5">Empresa</th>
                <th className="px-4 py-2.5">Funcionário</th>
                <th className="px-4 py-2.5">Trajeto</th>
                <th className="px-4 py-2.5">Categoria</th>
                <th className="px-4 py-2.5">Valor</th>
                <th className="px-4 py-2.5">Centro de Custo</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhuma corrida corporativa registrada.</td></tr>
              ) : filtradas.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(c.data)}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{c.empresaNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.funcionarioNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.origem} → {c.destino}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.categoria}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-emerald-400">{fmtBRL(c.valor)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.centroCustoNome || "—"}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center gap-2">
                      <StatusCorridaCorporativaBadge status={c.status} />
                      <select value={c.status} onChange={(e) => void mudarStatus(c.id, e.target.value as StatusCorridaCorporativa)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500">
                        <option value="SOLICITADA">Solicitada</option>
                        <option value="EM_ANDAMENTO">Em Andamento</option>
                        <option value="CONCLUIDA">Concluída</option>
                        <option value="CANCELADA">Cancelada</option>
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
          <DialogHeader><DialogTitle>Nova Corrida Corporativa</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Empresa</label>
              <select value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value, funcionarioId: "", centroCustoId: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Funcionário</label>
              <select value={form.funcionarioId} onChange={(e) => setForm({ ...form, funcionarioId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {funcionariosDaEmpresa.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Centro de Custo</label>
              <select value={form.centroCustoId} onChange={(e) => setForm({ ...form, centroCustoId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Nenhum</option>
                {centrosDaEmpresa.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data/Hora</label><input type="datetime-local" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Origem</label><input value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Destino</label><input value={form.destino} onChange={(e) => setForm({ ...form, destino: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor (R$)</label><input type="number" min={0} step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.funcionarioId || !form.origem.trim() || !form.destino.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Registrar Corrida"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CorridasCorporativasPage;
