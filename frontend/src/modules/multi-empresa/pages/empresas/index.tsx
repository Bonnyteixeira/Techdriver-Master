import React, { useEffect, useMemo, useState } from "react";
import { Download, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import {
  centrosCustoService, CentroCusto, Contrato, contratosService, CorridaCorporativa, corridasCorporativasService,
  Empresa, empresasService, FormaPagamentoEmpresa, Fatura, faturasService, FuncionarioCorporativo,
  funcionariosCorporativosService, StatusEmpresa,
} from "../../../../services/corporativo-mock.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatusEmpresaBadge, TenantSelectField, exportarCsv } from "../../components/shared";

const FORMAS_PAGAMENTO: { value: FormaPagamentoEmpresa; label: string }[] = [
  { value: "BOLETO", label: "Boleto" }, { value: "PIX", label: "PIX" }, { value: "CARTAO_CREDITO", label: "Cartão de Crédito" }, { value: "TRANSFERENCIA", label: "Transferência" },
];

const FORM_VAZIO = {
  tenantId: "", razaoSocial: "", nomeFantasia: "", cnpj: "", inscricaoEstadual: "", inscricaoMunicipal: "",
  responsavel: "", cargo: "", ddd: "", telefone: "", whatsapp: "", email: "",
  cep: "", endereco: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "",
  limiteCredito: 5000, formaPagamento: "BOLETO" as FormaPagamentoEmpresa, diaFechamento: 25, diaVencimento: 10,
  status: "ATIVA" as StatusEmpresa, portalAtivo: false, portalEmail: "",
};

const EmpresasPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Empresa | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepErro, setCepErro] = useState("");
  const [busca, setBusca] = useState("");

  const [portalEmpresa, setPortalEmpresa] = useState<Empresa | null>(null);
  const [portalFuncionarios, setPortalFuncionarios] = useState<FuncionarioCorporativo[]>([]);
  const [portalCorridas, setPortalCorridas] = useState<CorridaCorporativa[]>([]);
  const [portalFaturas, setPortalFaturas] = useState<Fatura[]>([]);
  const [portalContratos, setPortalContratos] = useState<Contrato[]>([]);
  const [portalCentrosCusto, setPortalCentrosCusto] = useState<CentroCusto[]>([]);

  const carregar = () => {
    setLoading(true);
    empresasService.list(rede.tenantId).then(setEmpresas).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtradas = useMemo(() => busca ? empresas.filter((e) => e.nomeFantasia.toLowerCase().includes(busca.toLowerCase()) || e.cnpj.includes(busca)) : empresas, [empresas, busca]);

  const abrirNova = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setCepErro(""); setModalAberto(true); };
  const abrirEdicao = (e: Empresa) => {
    setEditando(e);
    setForm({
      tenantId: e.tenantId, razaoSocial: e.razaoSocial, nomeFantasia: e.nomeFantasia, cnpj: e.cnpj, inscricaoEstadual: e.inscricaoEstadual,
      inscricaoMunicipal: e.inscricaoMunicipal, responsavel: e.responsavel, cargo: e.cargo, ddd: e.ddd, telefone: e.telefone, whatsapp: e.whatsapp,
      email: e.email, cep: e.cep, endereco: e.endereco, numero: e.numero, complemento: e.complemento, bairro: e.bairro, cidade: e.cidade, estado: e.estado,
      limiteCredito: e.limiteCredito, formaPagamento: e.formaPagamento, diaFechamento: e.diaFechamento, diaVencimento: e.diaVencimento,
      status: e.status, portalAtivo: e.portalAtivo, portalEmail: e.portalEmail,
    });
    setCepErro("");
    setModalAberto(true);
  };

  const buscarCep = async (valorDigitado: string) => {
    const digits = valorDigitado.replace(/\D/g, "").slice(0, 8);
    const formatado = digits.replace(/^(\d{5})(\d)/, "$1-$2");
    setForm((f) => ({ ...f, cep: formatado }));
    setCepErro("");
    if (digits.length !== 8) return;
    setCepLoading(true);
    try {
      const resp = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await resp.json();
      if (data.erro) setCepErro("CEP não encontrado.");
      else setForm((f) => ({ ...f, endereco: data.logradouro || f.endereco, bairro: data.bairro || f.bairro, cidade: data.localidade || f.cidade, estado: data.uf || f.estado }));
    } catch {
      setCepErro("Não foi possível buscar o CEP. Preencha o endereço manualmente.");
    } finally {
      setCepLoading(false);
    }
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nomeFantasia.trim() || !form.cnpj.trim()) return;
    setSalvando(true);
    if (editando) await empresasService.update(editando.id, { ...form, tenantId }, user?.name ?? "Sistema");
    else await empresasService.create({ ...form, tenantId }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (e: Empresa) => { await empresasService.remove(e.id, user?.name ?? "Sistema"); carregar(); };

  const verPortal = async (e: Empresa) => {
    setPortalEmpresa(e);
    const [func, cor, fat, ctr, cc] = await Promise.all([
      funcionariosCorporativosService.list(e.tenantId), corridasCorporativasService.list(e.tenantId),
      faturasService.list(e.tenantId), contratosService.list(e.tenantId), centrosCustoService.list(e.tenantId),
    ]);
    setPortalFuncionarios(func.filter((f) => f.empresaId === e.id));
    setPortalCorridas(cor.filter((c) => c.empresaId === e.id));
    setPortalFaturas(fat.filter((f) => f.empresaId === e.id));
    setPortalContratos(ctr.filter((c) => c.empresaId === e.id));
    setPortalCentrosCusto(cc.filter((c) => c.empresaId === e.id));
  };

  const exportar = () => {
    const header = ["Razão Social", "Nome Fantasia", "CNPJ", "Cidade", "Status"];
    const rows = filtradas.map((e) => [e.razaoSocial, e.nomeFantasia, e.cnpj, e.cidade, e.status]);
    exportarCsv("empresas-corporativo", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader
        title="Empresas"
        subtitle="Empresas conveniadas para mobilidade corporativa."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNova} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Empresa</button>
          </>
        }
      />
      <CorporativoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Buscar</label>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou CNPJ..." className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
      </div>

      <SectionCard title="Empresas" description={`${filtradas.length} empresa(s) encontrada(s).`} accent="#0055FF">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Empresa</th>
                <th className="px-4 py-2.5">CNPJ</th>
                <th className="px-4 py-2.5">Cidade</th>
                <th className="px-4 py-2.5">Responsável</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma empresa cadastrada.</td></tr>
              ) : filtradas.map((e) => (
                <tr key={e.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle">
                    <p className="font-semibold text-white">{e.nomeFantasia}</p>
                    <p className="text-xs text-neutral-500">{e.razaoSocial}</p>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{e.cnpj}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{e.cidade}{e.estado ? ` - ${e.estado}` : ""}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{e.responsavel}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusEmpresaBadge status={e.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      {e.portalAtivo && <button onClick={() => void verPortal(e)} title="Ver Portal" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-sky-600"><Eye size={13} /></button>}
                      <button onClick={() => abrirEdicao(e)} title="Editar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={13} /></button>
                      <button onClick={() => void remover(e)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Empresa" : "Nova Empresa"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Empresariais</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Razão Social</label><input value={form.razaoSocial} onChange={(e) => setForm({ ...form, razaoSocial: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome Fantasia</label><input value={form.nomeFantasia} onChange={(e) => setForm({ ...form, nomeFantasia: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">CNPJ</label><input value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Inscrição Estadual</label><input value={form.inscricaoEstadual} onChange={(e) => setForm({ ...form, inscricaoEstadual: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Inscrição Municipal</label><input value={form.inscricaoMunicipal} onChange={(e) => setForm({ ...form, inscricaoMunicipal: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Contatos</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Responsável</label><input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cargo</label><input value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">DDD</label><input value={form.ddd} onChange={(e) => setForm({ ...form, ddd: e.target.value })} maxLength={3} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone</label><input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">WhatsApp</label><input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="sm:col-span-2 space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Endereço</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">CEP</label>
                  <input value={form.cep} onChange={(e) => void buscarCep(e.target.value)} placeholder="00000-000" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                  {cepLoading && <p className="text-xs text-neutral-500">Buscando endereço...</p>}
                  {cepErro && <p className="text-xs text-red-400">{cepErro}</p>}
                </div>
                <div className="sm:col-span-2 space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Rua</label><input value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Número</label><input value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Complemento</label><input value={form.complemento} onChange={(e) => setForm({ ...form, complemento: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Bairro</label><input value={form.bairro} onChange={(e) => setForm({ ...form, bairro: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label><input value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Estado</label><input value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value.toUpperCase() })} maxLength={2} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm uppercase text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Comerciais</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Limite de Crédito (R$)</label><input type="number" min={0} step="0.01" value={form.limiteCredito} onChange={(e) => setForm({ ...form, limiteCredito: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Forma de Pagamento</label>
                  <select value={form.formaPagamento} onChange={(e) => setForm({ ...form, formaPagamento: e.target.value as FormaPagamentoEmpresa })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    {FORMAS_PAGAMENTO.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Dia de Fechamento</label><input type="number" min={1} max={31} value={form.diaFechamento} onChange={(e) => setForm({ ...form, diaFechamento: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Dia de Vencimento</label><input type="number" min={1} max={31} value={form.diaVencimento} onChange={(e) => setForm({ ...form, diaVencimento: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusEmpresa })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="ATIVA">Ativa</option>
                    <option value="INATIVA">Inativa</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Portal Corporativo</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-2 text-sm text-neutral-300">
                  <Switch checked={form.portalAtivo} onCheckedChange={(v) => setForm({ ...form, portalAtivo: v })} /> Portal Habilitado
                </label>
                {form.portalAtivo && (
                  <div className="space-y-2.5"><label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Email de Acesso</label><input type="email" value={form.portalEmail} onChange={(e) => setForm({ ...form, portalEmail: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" /></div>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nomeFantasia.trim() || !form.cnpj.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Cadastrar Empresa"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!portalEmpresa} onOpenChange={(v) => { if (!v) setPortalEmpresa(null); }}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>Portal Corporativo — {portalEmpresa?.nomeFantasia}</DialogTitle></DialogHeader>
          <p className="text-xs text-neutral-500">Visão somente-leitura do que a empresa vê no próprio portal (sem acesso à administração da TechDriver).</p>
          <div className="space-y-3">
            <SectionCard title="Funcionários" className="p-3" accent="#3C82FF"><p className="text-sm text-neutral-300">{portalFuncionarios.length} funcionário(s) cadastrado(s)</p></SectionCard>
            <SectionCard title="Corridas" className="p-3" accent="#C084FC"><p className="text-sm text-neutral-300">{portalCorridas.length} corrida(s) registrada(s)</p></SectionCard>
            <SectionCard title="Faturas" className="p-3" accent="#34D399">
              <div className="space-y-1.5">
                {portalFaturas.slice(0, 5).map((f) => (
                  <div key={f.id} className="flex items-center justify-between text-xs text-neutral-400"><span>{f.numero}</span><span>{fmtBRL(f.valor)} · {fmtDateTime(f.createdAt)}</span></div>
                ))}
                {portalFaturas.length === 0 && <p className="text-sm text-neutral-500">Nenhuma fatura.</p>}
              </div>
            </SectionCard>
            <SectionCard title="Contratos" className="p-3" accent="#FBBF24"><p className="text-sm text-neutral-300">{portalContratos.length} contrato(s)</p></SectionCard>
            <SectionCard title="Centros de Custo" className="p-3" accent="#F59E0B"><p className="text-sm text-neutral-300">{portalCentrosCusto.length} centro(s) de custo</p></SectionCard>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EmpresasPage;
