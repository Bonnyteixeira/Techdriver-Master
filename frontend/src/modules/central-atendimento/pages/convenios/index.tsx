import React, { useEffect, useState } from "react";
import { Download, Plus, Edit2, Building2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { Switch } from "../../../../components/ui/switch";
import { conveniosService, Convenio } from "../../../../services/central-atendimento-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, exportarCsv } from "../../components/shared";

type FormConvenio = Omit<Convenio, "id" | "criadoEm" | "tenantId">;
const FORM_VAZIO: FormConvenio = { razaoSocial: "", nomeFantasia: "", cnpj: "", responsavel: "", telefone: "", email: "", observacoes: "", ativo: true };

const Convenios: React.FC = () => {
  const rede = useRedeVisao();
  const [convenios, setConvenios] = useState<Convenio[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormConvenio>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    conveniosService.list(rede.tenantId).then(setConvenios).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (c: Convenio) => { setForm({ razaoSocial: c.razaoSocial, nomeFantasia: c.nomeFantasia, cnpj: c.cnpj, responsavel: c.responsavel, telefone: c.telefone, email: c.email, observacoes: c.observacoes ?? "", ativo: c.ativo }); setEditandoId(c.id); setModalAberto(true); };

  const salvar = async () => {
    if (!form.razaoSocial.trim() || !form.nomeFantasia.trim() || !form.cnpj.trim()) return;
    if (editandoId) await conveniosService.update(editandoId, form);
    else await conveniosService.create({ ...form, tenantId: rede.tenantId ?? "" });
    setModalAberto(false);
    carregar();
  };

  const alternarAtivo = async (c: Convenio) => {
    await conveniosService.update(c.id, { ativo: !c.ativo });
    carregar();
  };

  const linhas = () => convenios.map((c) => [c.razaoSocial, c.nomeFantasia, c.cnpj, c.responsavel, c.telefone, c.ativo ? "Ativo" : "Inativo"]);
  const header = ["Razão Social", "Nome Fantasia", "CNPJ", "Responsável", "Telefone", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader
        title="Convênios"
        subtitle="Empresas e instituições que solicitam corridas pela central — apenas identificação, sem forma de pagamento vinculada."
        actions={
          <>
            <button onClick={() => exportarCsv("convenios", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Convênio</button>
          </>
        }
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Razão Social</th>
              <th className="px-4 py-3">Nome Fantasia</th>
              <th className="px-4 py-3">CNPJ</th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : convenios.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum convênio cadastrado.</td></tr>
            ) : convenios.map((c) => (
              <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-300">{c.razaoSocial}</td>
                <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 font-semibold text-white"><Building2 size={13} className="text-neutral-500" /> {c.nomeFantasia}</span></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{c.cnpj}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{c.responsavel}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{c.telefone}</td>
                <td className="px-4 py-2.5 align-middle"><Switch checked={c.ativo} onCheckedChange={() => void alternarAtivo(c)} /></td>
                <td className="px-4 py-2.5 align-middle">
                  <button onClick={() => abrirEdicao(c)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Edit2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editandoId ? "Editar Convênio" : "Novo Convênio"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Razão Social *</label>
              <input value={form.razaoSocial} onChange={(e) => setForm({ ...form, razaoSocial: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome Fantasia *</label>
              <input value={form.nomeFantasia} onChange={(e) => setForm({ ...form, nomeFantasia: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">CNPJ *</label>
              <input value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Responsável</label>
              <input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone</label>
              <input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">E-mail</label>
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
              <textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300 sm:col-span-2">
              <span>Convênio Ativo</span>
              <Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} />
            </label>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.razaoSocial.trim() || !form.nomeFantasia.trim() || !form.cnpj.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Convenios;
