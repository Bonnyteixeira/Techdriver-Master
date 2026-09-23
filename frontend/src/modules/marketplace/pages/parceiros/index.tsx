import React, { useMemo, useState } from "react";
import { CheckCircle2, Download, Pause, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import {
  BeneficioOferecido, CreatePartnerPayload, marketplacePartnersService, MarketplacePartner, PartnerCategory,
} from "../../../../services/marketplace-partners.service";
import { exportarCsv, MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatusParceiroBadge, TenantSelectField } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const CATEGORIAS: { value: PartnerCategory; label: string }[] = [
  { value: "OFICINA", label: "Oficina" }, { value: "LAVA_RAPIDO", label: "Lava-Rápido" }, { value: "SEGURADORA", label: "Seguradora" },
  { value: "RASTREADOR", label: "Rastreador" }, { value: "PECAS_AUTOMOTIVAS", label: "Peças Automotivas" },
  { value: "BENEFICIOS_MOTORISTA", label: "Benefícios Motorista" }, { value: "CONVENIO", label: "Convênio" },
  { value: "SEGUROS", label: "Seguros" }, { value: "EDUCACAO", label: "Educação" }, { value: "BENEFICIOS", label: "Benefícios" },
  { value: "GERAL", label: "Geral" }, { value: "OUTRO", label: "Outro" },
];

const BENEFICIOS_OPCOES: { value: BeneficioOferecido; label: string }[] = [
  { value: "DESCONTO", label: "Desconto" }, { value: "CASHBACK", label: "Cashback" }, { value: "CONVENIO", label: "Convênio" },
  { value: "FIDELIDADE", label: "Programa de Fidelidade" }, { value: "EXCLUSIVO", label: "Benefícios Exclusivos" },
];

const FORM_VAZIO = {
  tenantId: "", name: "", razaoSocial: "", cnpj: "", inscricaoEstadual: "", responsavel: "", category: "GERAL" as PartnerCategory,
  ddd: "", contactPhone: "", whatsapp: "", contactEmail: "", websiteUrl: "", cep: "", endereco: "", numero: "", complemento: "",
  bairro: "", cidade: "", estado: "", beneficios: [] as BeneficioOferecido[], description: "",
};

const ParceirosPage: React.FC = () => {
  const rede = useRedeVisao();
  const [parceiros, setParceiros] = useState<MarketplacePartner[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<MarketplacePartner | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepErro, setCepErro] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState<PartnerCategory | "">("");

  // Página pedida vale só para o escopo (franquia + filtro) em que foi pedida —
  // trocar de franquia/filtro volta para a página 1 sem precisar de effect de reset.
  const escopo = `${rede.tenantId ?? ""}|${filtroCategoria}`;
  const [pedido, setPedido] = useState({ escopo, pagina: 1 });
  const pagina = pedido.escopo === escopo ? pedido.pagina : 1;

  const { loading, recarregar } = useCarregamento(() => {
    return marketplacePartnersService.list({ tenantId: rede.tenantId, category: filtroCategoria || undefined, page: pagina, limit: 20 })
      .then((res) => { setParceiros(res.data); setMeta(res.meta); })
      .catch(() => setParceiros([]));
  }, [rede.tenantId, filtroCategoria, pagina]);

  const carregar = (page = 1) => {
    if (page === pagina) void recarregar();
    else setPedido({ escopo, pagina: page });
  };

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setCepErro(""); setModalAberto(true); };
  const abrirEdicao = (p: MarketplacePartner) => {
    setEditando(p);
    setForm({
      tenantId: p.tenantId, name: p.name, razaoSocial: p.razaoSocial ?? "", cnpj: p.cnpj ?? "", inscricaoEstadual: p.inscricaoEstadual ?? "",
      responsavel: p.responsavel ?? "", category: p.category, ddd: p.ddd ?? "", contactPhone: p.contactPhone ?? "", whatsapp: p.whatsapp ?? "",
      contactEmail: p.contactEmail, websiteUrl: p.websiteUrl ?? "", cep: p.cep ?? "", endereco: p.endereco ?? "", numero: p.numero ?? "",
      complemento: p.complemento ?? "", bairro: p.bairro ?? "", cidade: p.cidade ?? "", estado: p.estado ?? "", beneficios: p.beneficios ?? [],
      description: p.description ?? "",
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

  const toggleBeneficio = (b: BeneficioOferecido) => {
    setForm((f) => ({ ...f, beneficios: f.beneficios.includes(b) ? f.beneficios.filter((x) => x !== b) : [...f.beneficios, b] }));
  };

  const salvar = async () => {
    if (!form.name.trim() || !form.contactEmail.trim()) return;
    setSalvando(true);
    const payload: CreatePartnerPayload = {
      tenantId: rede.isMaster ? (form.tenantId || undefined) : undefined,
      name: form.name, category: form.category, contactEmail: form.contactEmail, contactPhone: form.contactPhone || undefined,
      description: form.description || undefined, websiteUrl: form.websiteUrl || undefined, cnpj: form.cnpj || undefined,
      razaoSocial: form.razaoSocial || undefined, inscricaoEstadual: form.inscricaoEstadual || undefined, responsavel: form.responsavel || undefined,
      ddd: form.ddd || undefined, whatsapp: form.whatsapp || undefined, cep: form.cep || undefined, endereco: form.endereco || undefined,
      numero: form.numero || undefined, complemento: form.complemento || undefined, bairro: form.bairro || undefined,
      cidade: form.cidade || undefined, estado: form.estado || undefined, beneficios: form.beneficios.length ? form.beneficios : undefined,
    };
    try {
      if (editando) await marketplacePartnersService.update(editando.id, payload);
      else await marketplacePartnersService.create(payload);
      setModalAberto(false);
      carregar(meta.page);
    } finally {
      setSalvando(false);
    }
  };

  const ativar = async (p: MarketplacePartner) => { await marketplacePartnersService.activate(p.id).catch(() => null); carregar(meta.page); };
  const suspender = async (p: MarketplacePartner) => { await marketplacePartnersService.suspend(p.id).catch(() => null); carregar(meta.page); };
  const remover = async (p: MarketplacePartner) => { await marketplacePartnersService.remove(p.id).catch(() => null); carregar(meta.page); };

  const nomeCategoria = useMemo(() => new Map(CATEGORIAS.map((c) => [c.value, c.label])), []);

  const exportar = () => {
    const header = ["Nome", "CNPJ", "Categoria", "Cidade", "Status"];
    const rows = parceiros.map((p) => [p.name, p.cnpj ?? "—", nomeCategoria.get(p.category) ?? p.category, p.cidade ?? "—", p.status]);
    exportarCsv("parceiros-marketplace", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Parceiros"
        subtitle={`${meta.total} parceiro(s) cadastrado(s).`}
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Parceiro</button>
          </>
        }
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value as PartnerCategory | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {CATEGORIAS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Parceiros" description={`${parceiros.length} registro(s) nesta página.`} helpKey="marketplace.parceiros" accent="#C084FC">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Categoria</th>
                <th className="px-4 py-2.5">Cidade / Estado</th>
                <th className="px-4 py-2.5">Contato</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : parceiros.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum parceiro encontrado.</td></tr>
              ) : parceiros.map((p) => (
                <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle">
                    <p className="font-semibold text-white">{p.name}</p>
                    {p.cnpj && <p className="text-xs text-neutral-500">{p.cnpj}</p>}
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{nomeCategoria.get(p.category) ?? p.category}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{p.cidade ? `${p.cidade}${p.estado ? ` - ${p.estado}` : ""}` : "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{p.contactEmail}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusParceiroBadge status={p.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      {p.status !== "ATIVO" && <button onClick={() => void ativar(p)} title="Ativar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-emerald-600"><CheckCircle2 size={13} /></button>}
                      {p.status === "ATIVO" && <button onClick={() => void suspender(p)} title="Suspender" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-amber-600"><Pause size={13} /></button>}
                      <button onClick={() => abrirEdicao(p)} title="Editar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={13} /></button>
                      <button onClick={() => void remover(p)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {meta.totalPages > 1 && (
          <div className="mt-3 flex items-center justify-between text-sm text-neutral-400">
            <span>Página {meta.page} de {meta.totalPages}</span>
            <div className="flex gap-2">
              <button disabled={meta.page <= 1} onClick={() => carregar(meta.page - 1)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 disabled:opacity-40 hover:bg-neutral-700 transition">Anterior</button>
              <button disabled={meta.page >= meta.totalPages} onClick={() => carregar(meta.page + 1)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 disabled:opacity-40 hover:bg-neutral-700 transition">Próxima</button>
            </div>
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Parceiro" : "Novo Parceiro"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Empresariais</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Razão Social</label><input value={form.razaoSocial} onChange={(e) => setForm({ ...form, razaoSocial: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Nome Fantasia</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">CNPJ</label><input value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Inscrição Estadual</label><input value={form.inscricaoEstadual} onChange={(e) => setForm({ ...form, inscricaoEstadual: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Responsável</label><input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as PartnerCategory })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                    {CATEGORIAS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Descrição</label><textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Contatos</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">DDD</label><input value={form.ddd} onChange={(e) => setForm({ ...form, ddd: e.target.value })} maxLength={3} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Telefone</label><input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">WhatsApp</label><input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Site</label><input value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="sm:col-span-2 xl:col-span-4 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Email</label><input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Endereço</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">CEP</label>
                  <input value={form.cep} onChange={(e) => void buscarCep(e.target.value)} placeholder="00000-000" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
                  {cepLoading && <p className="text-xs text-neutral-500">Buscando endereço...</p>}
                  {cepErro && <p className="text-xs text-red-400">{cepErro}</p>}
                </div>
                <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Rua</label><input value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Número</label><input value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Complemento</label><input value={form.complemento} onChange={(e) => setForm({ ...form, complemento: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Bairro</label><input value={form.bairro} onChange={(e) => setForm({ ...form, bairro: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Cidade</label><input value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Estado</label><input value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value.toUpperCase() })} maxLength={2} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs uppercase text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Benefícios Oferecidos</p>
              <div className="flex flex-wrap gap-2">
                {BENEFICIOS_OPCOES.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => toggleBeneficio(b.value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${form.beneficios.includes(b.value) ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.name.trim() || !form.contactEmail.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Cadastrar Parceiro"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ParceirosPage;
