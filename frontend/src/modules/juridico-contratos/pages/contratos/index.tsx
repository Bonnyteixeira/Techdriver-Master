import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Download, Paperclip, FileSignature, RefreshCcw, Ban } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { CategoriaSelect } from "../../../../components/ui/categoria-select";
import {
  contratosService, Contrato, TIPOS_CONTRATO, TipoContrato, VINCULACOES, Vinculacao,
  calcularStatusVencimento, StatusContrato, STATUS_CONTRATO_LABEL,
} from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import AvisoFranquiaObrigatoria from "../../../../components/AvisoFranquiaObrigatoria";
import { useTenantObrigatorio } from "../../../../hooks/useTenantObrigatorio";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, StatusVencimentoBadge, UploadArea, exportarCsv, useJanelaVencimentoDias } from "../../components/shared";

const CATEGORIAS_CONTRATO = ["Comercial", "Operacional", "Administrativo", "Trabalhista", "Financeiro", "Outros"];

interface FormContrato {
  titulo: string; tipoContrato: TipoContrato; numeroContrato: string; categoria: string; responsavel: string;
  contratanteNome: string; contratadoNome: string; cpfCnpj: string; telefone: string; email: string;
  dataInicial: string; dataFinal: string; renovacaoAutomatica: boolean;
  valorContratual: string; periodicidade: string; observacoes: string;
  vinculacao: Vinculacao; vinculoNome: string;
  arquivo: string | null; arquivoNome: string | null;
}
const FORM_VAZIO: FormContrato = {
  titulo: "", tipoContrato: "Contrato de Franquia", numeroContrato: "", categoria: "Comercial", responsavel: "",
  contratanteNome: "", contratadoNome: "", cpfCnpj: "", telefone: "", email: "",
  dataInicial: "", dataFinal: "", renovacaoAutomatica: false,
  valorContratual: "", periodicidade: "Mensal", observacoes: "",
  vinculacao: "Matriz", vinculoNome: "",
  arquivo: null, arquivoNome: null,
};

const Contratos: React.FC = () => {
  const rede = useRedeVisao();
  const { precisaFranquia, exigirFranquia } = useTenantObrigatorio();
  const janela = useJanelaVencimentoDias(rede.tenantId);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormContrato>(FORM_VAZIO);
  const [filtroTipo, setFiltroTipo] = useState<"TODOS" | TipoContrato>("TODOS");

  const carregar = () => {
    setLoading(true);
    contratosService.list(rede.tenantId).then(setContratos).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroTipo === "TODOS" ? contratos : contratos.filter((c) => c.tipoContrato === filtroTipo), [contratos, filtroTipo]);

  const abrirNovo = () => { if (!exigirFranquia()) return; setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (c: Contrato) => {
    setForm({
      titulo: c.titulo, tipoContrato: c.tipoContrato, numeroContrato: c.numeroContrato ?? "", categoria: c.categoria ?? "Comercial", responsavel: c.responsavel ?? "",
      contratanteNome: c.contratanteNome, contratadoNome: c.contratadoNome, cpfCnpj: c.cpfCnpj ?? "", telefone: c.telefone ?? "", email: c.email ?? "",
      dataInicial: c.dataInicial, dataFinal: c.dataFinal, renovacaoAutomatica: c.renovacaoAutomatica,
      valorContratual: c.valorContratual != null ? String(c.valorContratual) : "", periodicidade: c.periodicidade ?? "Mensal", observacoes: c.observacoes ?? "",
      vinculacao: c.vinculacao, vinculoNome: c.vinculoNome ?? "",
      arquivo: c.arquivo ?? null, arquivoNome: c.arquivoNome ?? null,
    });
    setEditandoId(c.id);
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!editandoId && !exigirFranquia()) return;
    if (!form.titulo.trim() || !form.contratanteNome.trim() || !form.contratadoNome.trim() || !form.dataInicial || !form.dataFinal) return;
    const payload = {
      titulo: form.titulo.trim(), tipoContrato: form.tipoContrato, numeroContrato: form.numeroContrato.trim() || undefined,
      categoria: form.categoria, responsavel: form.responsavel.trim() || undefined,
      contratanteNome: form.contratanteNome.trim(), contratadoNome: form.contratadoNome.trim(),
      cpfCnpj: form.cpfCnpj.trim() || undefined, telefone: form.telefone.trim() || undefined, email: form.email.trim() || undefined,
      dataInicial: form.dataInicial, dataFinal: form.dataFinal, renovacaoAutomatica: form.renovacaoAutomatica,
      valorContratual: form.valorContratual ? Number(form.valorContratual) : undefined, periodicidade: form.periodicidade || undefined,
      observacoes: form.observacoes.trim() || undefined,
      vinculacao: form.vinculacao, vinculoNome: form.vinculoNome.trim() || undefined,
      arquivo: form.arquivo, arquivoNome: form.arquivoNome,
    };
    if (editandoId) await contratosService.update(editandoId, payload);
    else await contratosService.create({ ...payload, tenantId: rede.tenantId ?? "" });
    setModalAberto(false);
    carregar();
  };

  const remover = async (c: Contrato) => {
    if (!window.confirm(`Excluir o contrato "${c.titulo}"?`)) return;
    await contratosService.remove(c.id);
    carregar();
  };

  const assinar = async (c: Contrato) => {
    if (!window.confirm(`Registrar assinatura do contrato "${c.titulo}"?`)) return;
    await contratosService.sign(c.id);
    carregar();
  };
  const cancelar = async (c: Contrato) => {
    if (!window.confirm(`Cancelar o contrato "${c.titulo}"?`)) return;
    await contratosService.updateStatus(c.id, "CANCELADO" as StatusContrato);
    carregar();
  };

  const [renovando, setRenovando] = useState<Contrato | null>(null);
  const [novaDataFinal, setNovaDataFinal] = useState("");
  const abrirRenovacao = (c: Contrato) => { setRenovando(c); setNovaDataFinal(""); };
  const confirmarRenovacao = async () => {
    if (!renovando || !novaDataFinal) return;
    await contratosService.renew(renovando.id, novaDataFinal);
    setRenovando(null);
    carregar();
  };

  const exportar = () => {
    const header = ["Título", "Tipo", "Contratante", "Contratado", "Início", "Fim", "Vencimento", "Situação do Contrato"];
    const rows = filtrados.map((c) => [c.titulo, c.tipoContrato, c.contratanteNome, c.contratadoNome, fmtDate(c.dataInicial), fmtDate(c.dataFinal), calcularStatusVencimento(c.dataFinal, janela), STATUS_CONTRATO_LABEL[c.status]]);
    exportarCsv("contratos-juridico", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Contratos"
        subtitle="Gestão de contratos com controle automático de vigência e vencimento."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Contrato</button>
          </>
        }
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      {precisaFranquia && <AvisoFranquiaObrigatoria />}

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setFiltroTipo("TODOS")} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filtroTipo === "TODOS" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>Todos</button>
        {TIPOS_CONTRATO.map((t) => (
          <button key={t} onClick={() => setFiltroTipo(t)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filtroTipo === t ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{t}</button>
        ))}
      </div>

      <SectionCard title="Contratos Cadastrados" className="!p-0" helpKey="juridico_contratos.contratos">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Título</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Contratante / Contratado</th>
                <th className="px-4 py-3">Vigência</th>
                <th className="px-4 py-3">Valor</th>
                <th className="px-4 py-3">Vencimento</th>
                <th className="px-4 py-3">Situação do Contrato</th>
                <th className="px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum contrato cadastrado.</td></tr>
              ) : filtrados.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">
                    <span className="flex items-center gap-1.5">{c.titulo} {c.arquivo && <Paperclip size={12} className="text-neutral-500" />}</span>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.tipoContrato}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.contratanteNome} → {c.contratadoNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(c.dataInicial)} – {fmtDate(c.dataFinal)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.valorContratual != null ? fmtBRL(c.valorContratual) : "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusVencimentoBadge status={calcularStatusVencimento(c.dataFinal, janela)} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{STATUS_CONTRATO_LABEL[c.status]}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex gap-1.5">
                      {(c.status === "RASCUNHO" || c.status === "PENDENTE_ASSINATURA") && (
                        <button onClick={() => void assinar(c)} title="Registrar assinatura" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-emerald-500 hover:text-emerald-300"><FileSignature size={14} /></button>
                      )}
                      {c.status === "ATIVO" && (
                        <button onClick={() => abrirRenovacao(c)} title="Renovar contrato" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-blue-500 hover:text-blue-300"><RefreshCcw size={14} /></button>
                      )}
                      {(c.status === "ATIVO" || c.status === "PENDENTE_ASSINATURA") && (
                        <button onClick={() => void cancelar(c)} title="Cancelar contrato" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-amber-500 hover:text-amber-300"><Ban size={14} /></button>
                      )}
                      <button onClick={() => abrirEdicao(c)} title="Editar dados" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                      <button onClick={() => void remover(c)} title="Excluir" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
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
          <DialogHeader><DialogTitle>{editandoId ? "Editar Contrato" : "Novo Contrato"}</DialogTitle></DialogHeader>
          <div className="space-y-5">
            <div>
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Gerais</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título *</label>
                  <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Contrato *</label>
                  <select value={form.tipoContrato} onChange={(e) => setForm({ ...form, tipoContrato: e.target.value as TipoContrato })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    {TIPOS_CONTRATO.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Número do Contrato</label>
                  <input value={form.numeroContrato} onChange={(e) => setForm({ ...form, numeroContrato: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
                  <CategoriaSelect value={form.categoria} onChange={(v) => setForm({ ...form, categoria: v })} opcoes={CATEGORIAS_CONTRATO} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Responsável</label>
                  <input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Partes Envolvidas</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Contratante *</label>
                  <input value={form.contratanteNome} onChange={(e) => setForm({ ...form, contratanteNome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Contratado *</label>
                  <input value={form.contratadoNome} onChange={(e) => setForm({ ...form, contratadoNome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">CPF/CNPJ</label>
                  <input value={form.cpfCnpj} onChange={(e) => setForm({ ...form, cpfCnpj: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone</label>
                  <input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">E-mail</label>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Vigência</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Inicial *</label>
                  <input type="date" value={form.dataInicial} onChange={(e) => setForm({ ...form, dataInicial: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Final *</label>
                  <input type="date" value={form.dataFinal} onChange={(e) => setForm({ ...form, dataFinal: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="sm:col-span-2">
                  <label className="flex items-center gap-2 text-sm text-neutral-300">
                    <input type="checkbox" checked={form.renovacaoAutomatica} onChange={(e) => setForm({ ...form, renovacaoAutomatica: e.target.checked })} className="h-4 w-4 accent-[#0055FF]" />
                    Renovação Automática
                  </label>
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Valores</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor Contratual</label>
                  <input type="number" step="0.01" value={form.valorContratual} onChange={(e) => setForm({ ...form, valorContratual: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Periodicidade</label>
                  <select value={form.periodicidade} onChange={(e) => setForm({ ...form, periodicidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="Único">Único</option><option value="Mensal">Mensal</option><option value="Trimestral">Trimestral</option><option value="Anual">Anual</option>
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
                  <textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Vinculação</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Vinculado a *</label>
                  <select value={form.vinculacao} onChange={(e) => setForm({ ...form, vinculacao: e.target.value as Vinculacao })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    {VINCULACOES.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome do Vínculo</label>
                  <input value={form.vinculoNome} onChange={(e) => setForm({ ...form, vinculoNome: e.target.value })} placeholder="Ex: Franquia São Paulo Zona Sul" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <UploadArea
                label="Arquivo do Contrato"
                value={form.arquivo}
                nomeArquivo={form.arquivoNome}
                onChange={(dataUrl, nome) => setForm({ ...form, arquivo: dataUrl, arquivoNome: nome })}
                onClear={() => setForm({ ...form, arquivo: null, arquivoNome: null })}
              />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || !form.contratanteNome.trim() || !form.contratadoNome.trim() || !form.dataInicial || !form.dataFinal} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!renovando} onOpenChange={(open) => !open && setRenovando(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Renovar Contrato</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-400">
            Cria uma nova versão do contrato "{renovando?.titulo}" (o registro atual passa para "Renovado", mantendo o histórico completo).
          </p>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nova Data de Vencimento *</label>
            <input type="date" value={novaDataFinal} onChange={(e) => setNovaDataFinal(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setRenovando(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!novaDataFinal} onClick={() => void confirmarRenovacao()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Renovar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Contratos;
