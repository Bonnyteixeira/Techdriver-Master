import React, { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtDateTime } from "../../../../lib/utils";
import {
  Empresa, empresasService, FuncionarioCorporativo, funcionariosCorporativosService, Solicitacao,
  solicitacoesService, StatusSolicitacao, TIPOS_SOLICITACAO, TipoSolicitacao,
} from "../../../../services/corporativo-mock.service";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatusSolicitacaoBadge, TenantSelectField } from "../../components/shared";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const FORM_VAZIO = {
  tenantId: "", empresaId: "", funcionarioId: "", tipo: "INDIVIDUAL" as TipoSolicitacao, origem: "", destino: "",
  dataHora: new Date().toISOString().slice(0, 16), paraTerceiroNome: "", diasRecorrencia: [] as number[],
};

const SolicitacoesPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [solicitacoes, setSolicitacoes] = useState<Solicitacao[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [funcionarios, setFuncionarios] = useState<FuncionarioCorporativo[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroStatus, setFiltroStatus] = useState<StatusSolicitacao | "">("");

  const carregar = () => {
    setLoading(true);
    Promise.all([solicitacoesService.list(rede.tenantId), empresasService.list(rede.tenantId), funcionariosCorporativosService.list(rede.tenantId)])
      .then(([s, e, f]) => { setSolicitacoes(s); setEmpresas(e); setFuncionarios(f); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroStatus ? solicitacoes.filter((s) => s.status === filtroStatus) : solicitacoes, [solicitacoes, filtroStatus]);
  const funcionariosDaEmpresa = useMemo(() => funcionarios.filter((f) => f.empresaId === form.empresaId), [funcionarios, form.empresaId]);

  const abrirNova = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "", empresaId: empresas[0]?.id ?? "" }); setModalAberto(true); };

  const toggleDia = (dia: number) => setForm((f) => ({ ...f, diasRecorrencia: f.diasRecorrencia.includes(dia) ? f.diasRecorrencia.filter((d) => d !== dia) : [...f.diasRecorrencia, dia] }));

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    const empresa = empresas.find((e) => e.id === form.empresaId);
    const funcionario = funcionarios.find((f) => f.id === form.funcionarioId);
    if (!tenantId || !empresa || !funcionario || !form.origem.trim() || !form.destino.trim()) return;
    setSalvando(true);
    await solicitacoesService.create({
      tenantId, empresaId: empresa.id, empresaNome: empresa.nomeFantasia, funcionarioId: funcionario.id, funcionarioNome: funcionario.nome,
      tipo: form.tipo, origem: form.origem, destino: form.destino, dataHora: form.dataHora, paraTerceiroNome: form.paraTerceiroNome, diasRecorrencia: form.diasRecorrencia,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const mudarStatus = async (id: string, status: StatusSolicitacao) => {
    await solicitacoesService.updateStatus(id, status, user?.name ?? "Sistema");
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader
        title="Solicitações"
        subtitle="Solicitações de corrida corporativa: individual, para terceiros, agendamento ou recorrente."
        actions={<button onClick={abrirNova} disabled={empresas.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Plus size={16} /> Nova Solicitação</button>}
      />
      <CorporativoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as StatusSolicitacao | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            <option value="PENDENTE">Pendente</option>
            <option value="APROVADA">Aprovada</option>
            <option value="REJEITADA">Rejeitada</option>
            <option value="CONVERTIDA">Convertida em Corrida</option>
          </select>
        </div>
      </div>

      <SectionCard title="Solicitações" description={`${filtrados.length} solicitação(ões) encontrada(s).`} accent="#38BDF8">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Funcionário</th>
                <th className="px-4 py-2.5">Trajeto</th>
                <th className="px-4 py-2.5">Data/Hora</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma solicitação registrada.</td></tr>
              ) : filtrados.map((s) => (
                <tr key={s.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{TIPOS_SOLICITACAO.find((t) => t.value === s.tipo)?.label}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{s.funcionarioNome}{s.paraTerceiroNome ? ` → ${s.paraTerceiroNome}` : ""}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{s.origem} → {s.destino}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(s.dataHora)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center gap-2">
                      <StatusSolicitacaoBadge status={s.status} />
                      <select value={s.status} onChange={(e) => void mudarStatus(s.id, e.target.value as StatusSolicitacao)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-white outline-none focus:border-blue-500">
                        <option value="PENDENTE">Pendente</option>
                        <option value="APROVADA">Aprovada</option>
                        <option value="REJEITADA">Rejeitada</option>
                        <option value="CONVERTIDA">Convertida</option>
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
          <DialogHeader><DialogTitle>Nova Solicitação</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Empresa</label>
              <select value={form.empresaId} onChange={(e) => setForm({ ...form, empresaId: e.target.value, funcionarioId: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Funcionário Solicitante</label>
              <select value={form.funcionarioId} onChange={(e) => setForm({ ...form, funcionarioId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione...</option>
                {funcionariosDaEmpresa.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoSolicitacao })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS_SOLICITACAO.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            {form.tipo === "TERCEIROS" && (
              <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome do Terceiro</label><input value={form.paraTerceiroNome} onChange={(e) => setForm({ ...form, paraTerceiroNome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            )}
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Origem</label><input value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Destino</label><input value={form.destino} onChange={(e) => setForm({ ...form, destino: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data/Hora</label><input type="datetime-local" value={form.dataHora} onChange={(e) => setForm({ ...form, dataHora: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
            {form.tipo === "RECORRENTE" && (
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Dias da Semana</label>
                <div className="flex flex-wrap gap-1.5">
                  {DIAS_SEMANA.map((label, idx) => (
                    <button key={idx} type="button" onClick={() => toggleDia(idx)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${form.diasRecorrencia.includes(idx) ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{label}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.funcionarioId || !form.origem.trim() || !form.destino.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Enviando..." : "Registrar Solicitação"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SolicitacoesPage;
