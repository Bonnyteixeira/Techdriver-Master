import React, { useEffect, useMemo, useState } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Convenio, conveniosService, StatusItem, TIPOS_CONVENIO, TipoConvenio } from "../../../../services/marketplace-mock.service";
import { MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatusItemBadge, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = {
  tenantId: "", tipo: "EMPRESA" as TipoConvenio, nome: "", cnpj: "", responsavel: "", telefone: "", email: "",
  condicoesComerciais: "", validade: new Date(new Date().setMonth(new Date().getMonth() + 12)).toISOString().slice(0, 10), status: "ATIVO" as StatusItem,
};

const ConveniosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [convenios, setConvenios] = useState<Convenio[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Convenio | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroTipo, setFiltroTipo] = useState<TipoConvenio | "">("");

  const carregar = () => {
    setLoading(true);
    conveniosService.list(rede.tenantId).then(setConvenios).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroTipo ? convenios.filter((c) => c.tipo === filtroTipo) : convenios, [convenios, filtroTipo]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (c: Convenio) => {
    setEditando(c);
    setForm({ tenantId: c.tenantId, tipo: c.tipo, nome: c.nome, cnpj: c.cnpj, responsavel: c.responsavel, telefone: c.telefone, email: c.email, condicoesComerciais: c.condicoesComerciais, validade: c.validade.slice(0, 10), status: c.status });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim()) return;
    setSalvando(true);
    const payload = { tenantId, tipo: form.tipo, nome: form.nome, cnpj: form.cnpj, responsavel: form.responsavel, telefone: form.telefone, email: form.email, condicoesComerciais: form.condicoesComerciais, validade: form.validade, status: form.status };
    if (editando) await conveniosService.update(editando.id, payload, user?.name ?? "Sistema");
    else await conveniosService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (c: Convenio) => { await conveniosService.remove(c.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Convênios"
        subtitle="Convênios com empresas, universidades, escolas, hospitais, hotéis, eventos, clubes e associações."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Convênio</button>}
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo</label>
          <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value as TipoConvenio | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {TIPOS_CONVENIO.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Convênios" description={`${filtrados.length} convênio(s) encontrado(s).`} accent="#34D399">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Responsável</th>
                <th className="px-4 py-2.5">Contato</th>
                <th className="px-4 py-2.5">Validade</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum convênio cadastrado.</td></tr>
              ) : filtrados.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle">
                    <p className="font-semibold text-white"><Building2 size={13} className="mr-1 inline text-neutral-500" />{c.nome}</p>
                    {c.cnpj && <p className="text-xs text-neutral-500">{c.cnpj}</p>}
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{TIPOS_CONVENIO.find((t) => t.value === c.tipo)?.label}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.responsavel}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.telefone || c.email}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(c.validade).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusItemBadge status={c.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      <button onClick={() => abrirEdicao(c)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={13} /></button>
                      <button onClick={() => void remover(c)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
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
          <DialogHeader><DialogTitle>{editando ? "Editar Convênio" : "Novo Convênio"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoConvenio })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                {TIPOS_CONVENIO.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Nome</label><input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">CNPJ</label><input value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Responsável</label><input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Telefone</label><input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Condições Comerciais</label><textarea rows={3} value={form.condicoesComerciais} onChange={(e) => setForm({ ...form, condicoesComerciais: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Validade</label><input type="date" value={form.validade} onChange={(e) => setForm({ ...form, validade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusItem })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                <option value="ATIVO">Ativo</option>
                <option value="INATIVO">Inativo</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Convênio"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ConveniosPage;
