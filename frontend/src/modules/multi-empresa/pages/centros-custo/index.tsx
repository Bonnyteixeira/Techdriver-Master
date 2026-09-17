import React, { useEffect, useMemo, useState } from "react";
import { Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { centrosCustoService, CentroCusto, Empresa, empresasService, StatusItem } from "../../../../services/corporativo-mock.service";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatusItemBadge, TenantSelectField } from "../../components/shared";

const NOMES_SUGERIDOS = ["RH", "Comercial", "Diretoria", "Operações", "Financeiro"];

const FORM_VAZIO = { tenantId: "", empresaId: "", codigo: "", nome: NOMES_SUGERIDOS[0], descricao: "", gestor: "", status: "ATIVO" as StatusItem };

const CentrosCustoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<CentroCusto | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroEmpresa, setFiltroEmpresa] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([centrosCustoService.list(rede.tenantId), empresasService.list(rede.tenantId)])
      .then(([c, e]) => { setCentros(c); setEmpresas(e); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroEmpresa ? centros.filter((c) => c.empresaId === filtroEmpresa) : centros, [centros, filtroEmpresa]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "", empresaId: empresas[0]?.id ?? "" }); setModalAberto(true); };
  const abrirEdicao = (c: CentroCusto) => {
    setEditando(c);
    setForm({ tenantId: c.tenantId, empresaId: c.empresaId, codigo: c.codigo, nome: c.nome, descricao: c.descricao, gestor: c.gestor, status: c.status });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const empresa = empresas.find((e) => e.id === form.empresaId);
    if (!tenantId || !form.nome.trim() || !empresa) return;
    setSalvando(true);
    const payload = { tenantId, empresaId: empresa.id, empresaNome: empresa.nomeFantasia, codigo: form.codigo, nome: form.nome, descricao: form.descricao, gestor: form.gestor, status: form.status };
    if (editando) await centrosCustoService.update(editando.id, payload, user?.name ?? "Sistema");
    else await centrosCustoService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (c: CentroCusto) => { await centrosCustoService.remove(c.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader
        title="Centros de Custos"
        subtitle="Estrutura de centros de custo por empresa conveniada."
        actions={<button onClick={abrirNovo} disabled={empresas.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Plus size={16} /> Novo Centro de Custo</button>}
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
      </div>

      <SectionCard title="Centros de Custo" description={`${filtrados.length} centro(s) encontrado(s).`} accent="#F59E0B">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Código</th>
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Empresa</th>
                <th className="px-4 py-2.5">Gestor</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum centro de custo cadastrado.</td></tr>
              ) : filtrados.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs text-[#3C82FF]">{c.codigo}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white"><Layers size={13} className="mr-1 inline text-neutral-500" />{c.nome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.empresaNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.gestor}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusItemBadge status={c.status} /></td>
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
        <DialogContent>
          <DialogHeader><DialogTitle>{editando ? "Editar Centro de Custo" : "Novo Centro de Custo"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Empresa</label>
              <select value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
              </select>
            </div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Código</label><input value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input list="nomes-cc" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              <datalist id="nomes-cc">{NOMES_SUGERIDOS.map((n) => <option key={n} value={n} />)}</datalist>
            </div>
            <div className="sm:col-span-2 space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label><textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Gestor</label><input value={form.gestor} onChange={(e) => setForm({ ...form, gestor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusItem })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="ATIVO">Ativo</option>
                <option value="INATIVO">Inativo</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.empresaId || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Centro de Custo"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CentrosCustoPage;
