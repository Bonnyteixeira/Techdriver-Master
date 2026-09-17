import React, { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, User } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtBRL } from "../../../../lib/utils";
import {
  centrosCustoService, CentroCusto, Empresa, empresasService, FuncionarioCorporativo, funcionariosCorporativosService, StatusItem,
} from "../../../../services/corporativo-mock.service";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatusItemBadge, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = {
  tenantId: "", empresaId: "", nome: "", cpf: "", email: "", telefone: "", centroCustoId: "", cargo: "", departamento: "",
  limiteValorDiario: 100, limiteValorMensal: 1500, limiteQtdCorridas: 30, horarioInicio: "06:00", horarioFim: "22:00", status: "ATIVO" as StatusItem,
};

const FuncionariosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [funcionarios, setFuncionarios] = useState<FuncionarioCorporativo[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [centrosCusto, setCentrosCusto] = useState<CentroCusto[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<FuncionarioCorporativo | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroEmpresa, setFiltroEmpresa] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([funcionariosCorporativosService.list(rede.tenantId), empresasService.list(rede.tenantId), centrosCustoService.list(rede.tenantId)])
      .then(([f, e, cc]) => { setFuncionarios(f); setEmpresas(e); setCentrosCusto(cc); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroEmpresa ? funcionarios.filter((f) => f.empresaId === filtroEmpresa) : funcionarios, [funcionarios, filtroEmpresa]);
  const centrosDaEmpresa = useMemo(() => centrosCusto.filter((cc) => cc.empresaId === form.empresaId), [centrosCusto, form.empresaId]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "", empresaId: empresas[0]?.id ?? "" }); setModalAberto(true); };
  const abrirEdicao = (f: FuncionarioCorporativo) => {
    setEditando(f);
    setForm({
      tenantId: f.tenantId, empresaId: f.empresaId, nome: f.nome, cpf: f.cpf, email: f.email, telefone: f.telefone, centroCustoId: f.centroCustoId,
      cargo: f.cargo, departamento: f.departamento, limiteValorDiario: f.limiteValorDiario, limiteValorMensal: f.limiteValorMensal,
      limiteQtdCorridas: f.limiteQtdCorridas, horarioInicio: f.horarioInicio, horarioFim: f.horarioFim, status: f.status,
    });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const empresa = empresas.find((e) => e.id === form.empresaId);
    const centroCusto = centrosCusto.find((c) => c.id === form.centroCustoId);
    if (!tenantId || !form.nome.trim() || !empresa) return;
    setSalvando(true);
    const payload = {
      tenantId, empresaId: empresa.id, empresaNome: empresa.nomeFantasia, nome: form.nome, cpf: form.cpf, email: form.email, telefone: form.telefone,
      centroCustoId: form.centroCustoId, centroCustoNome: centroCusto?.nome ?? "", cargo: form.cargo, departamento: form.departamento,
      limiteValorDiario: Number(form.limiteValorDiario) || 0, limiteValorMensal: Number(form.limiteValorMensal) || 0,
      limiteQtdCorridas: Number(form.limiteQtdCorridas) || 0, horarioInicio: form.horarioInicio, horarioFim: form.horarioFim, status: form.status,
    };
    if (editando) await funcionariosCorporativosService.update(editando.id, payload, user?.name ?? "Sistema");
    else await funcionariosCorporativosService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (f: FuncionarioCorporativo) => { await funcionariosCorporativosService.remove(f.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader
        title="Funcionários"
        subtitle="Colaboradores autorizados a utilizar o convênio corporativo."
        actions={<button onClick={abrirNovo} disabled={empresas.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Plus size={16} /> Novo Funcionário</button>}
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

      <SectionCard title="Funcionários" description={`${filtrados.length} funcionário(s) encontrado(s).`} accent="#3C82FF">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Empresa</th>
                <th className="px-4 py-2.5">Centro de Custo</th>
                <th className="px-4 py-2.5">Limite Diário</th>
                <th className="px-4 py-2.5">Limite Mensal</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum funcionário cadastrado.</td></tr>
              ) : filtrados.map((f) => (
                <tr key={f.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle">
                    <p className="font-semibold text-white"><User size={13} className="mr-1 inline text-neutral-500" />{f.nome}</p>
                    <p className="text-xs text-neutral-500">{f.cargo}</p>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{f.empresaNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{f.centroCustoNome || "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtBRL(f.limiteValorDiario)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtBRL(f.limiteValorMensal)}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusItemBadge status={f.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      <button onClick={() => abrirEdicao(f)} title="Editar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={13} /></button>
                      <button onClick={() => void remover(f)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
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
          <DialogHeader><DialogTitle>{editando ? "Editar Funcionário" : "Novo Funcionário"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Empresa</label>
                <select value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value, centroCustoId: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione...</option>
                  {empresas.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
                </select>
              </div>
              <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label><input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
              <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">CPF</label><input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
              <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
              <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone</label><input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Centro de Custo</label>
                <select value={form.centroCustoId} onChange={(e) => setForm({ ...form, centroCustoId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Nenhum</option>
                  {centrosDaEmpresa.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cargo</label><input value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
              <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Departamento</label><input value={form.departamento} onChange={(e) => setForm({ ...form, departamento: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusItem })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="ATIVO">Ativo</option>
                  <option value="INATIVO">Inativo</option>
                </select>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Limites</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor Diário (R$)</label><input type="number" min={0} step="0.01" value={form.limiteValorDiario} onChange={(e) => setForm({ ...form, limiteValorDiario: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor Mensal (R$)</label><input type="number" min={0} step="0.01" value={form.limiteValorMensal} onChange={(e) => setForm({ ...form, limiteValorMensal: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Qtd. de Corridas (mês)</label><input type="number" min={0} value={form.limiteQtdCorridas} onChange={(e) => setForm({ ...form, limiteQtdCorridas: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Horários Permitidos</label>
                  <div className="flex items-center gap-2">
                    <input type="time" value={form.horarioInicio} onChange={(e) => setForm({ ...form, horarioInicio: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                    <span className="text-neutral-500">—</span>
                    <input type="time" value={form.horarioFim} onChange={(e) => setForm({ ...form, horarioFim: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.empresaId || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Funcionário"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FuncionariosPage;
