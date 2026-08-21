import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Download, Paperclip, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { termosPoliticasService, TermoPolitica, TIPOS_TERMO, TipoTermo } from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, UploadArea, exportarCsv } from "../../components/shared";

interface FormTermo {
  tipo: TipoTermo; versao: string; data: string; responsavel: string; ativo: boolean; arquivo: string | null; arquivoNome: string | null; conteudo: string;
}
const FORM_VAZIO: FormTermo = { tipo: "Termos de Uso", versao: "", data: new Date().toISOString().slice(0, 10), responsavel: "", ativo: true, arquivo: null, arquivoNome: null, conteudo: "" };

const TermosPoliticas: React.FC = () => {
  const rede = useRedeVisao();
  const [termos, setTermos] = useState<TermoPolitica[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState<FormTermo>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    termosPoliticasService.list(rede.tenantId).then(setTermos).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const porTipo = useMemo(() => {
    const grupos = new Map<TipoTermo, TermoPolitica[]>();
    TIPOS_TERMO.forEach((t) => grupos.set(t, []));
    termos.forEach((t) => grupos.get(t.tipo)?.push(t));
    return grupos;
  }, [termos]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setModalAberto(true); };
  const salvar = async () => {
    if (!form.versao.trim() || !form.responsavel.trim() || !form.data) return;
    await termosPoliticasService.create({
      tipo: form.tipo, versao: form.versao.trim(), data: form.data, responsavel: form.responsavel.trim(),
      ativo: form.ativo, arquivo: form.arquivo, arquivoNome: form.arquivoNome,
      conteudo: form.conteudo.trim() || null, tenantId: rede.tenantId ?? "",
    });
    setModalAberto(false);
    carregar();
  };

  const remover = async (t: TermoPolitica) => {
    if (!window.confirm(`Excluir a versão "${t.tipo} v${t.versao}"?`)) return;
    await termosPoliticasService.remove(t.id);
    carregar();
  };

  const exportar = () => {
    const header = ["Tipo", "Versão", "Data", "Responsável", "Ativo"];
    const rows = termos.map((t) => [t.tipo, t.versao, fmtDate(t.data), t.responsavel, t.ativo ? "Sim" : "Não"]);
    exportarCsv("termos-politicas-juridico", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Termos e Políticas"
        subtitle="Histórico de versões de termos de uso, políticas de privacidade e regulamentos."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Versão</button>
          </>
        }
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      {loading ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
      ) : (
        <div className="space-y-3">
          {TIPOS_TERMO.map((tipo) => {
            const versoes = porTipo.get(tipo) ?? [];
            if (versoes.length === 0) return null;
            return (
              <SectionCard key={tipo} title={tipo} description={`${versoes.length} versão(ões) registrada(s)`}>
                <div className="overflow-x-auto rounded-lg border border-neutral-800">
                  <table className="min-w-full text-left text-sm">
                    <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                      <tr><th className="px-4 py-2.5">Versão</th><th className="px-4 py-2.5">Data</th><th className="px-4 py-2.5">Responsável</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Ações</th></tr>
                    </thead>
                    <tbody>
                      {versoes.map((t) => (
                        <tr key={t.id} className="border-b border-neutral-800">
                          <td className="px-4 py-2.5 font-semibold text-white"><span className="flex items-center gap-1.5">v{t.versao} {t.arquivo && <Paperclip size={12} className="text-neutral-500" />}</span></td>
                          <td className="px-4 py-2.5 text-neutral-400">{fmtDate(t.data)}</td>
                          <td className="px-4 py-2.5 text-neutral-400">{t.responsavel}</td>
                          <td className="px-4 py-2.5">
                            {t.ativo ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300"><CheckCircle2 size={11} /> Vigente</span>
                            ) : (
                              <span className="inline-flex rounded-full border border-neutral-700 bg-neutral-800 px-2.5 py-0.5 text-xs font-semibold text-neutral-400">Histórico</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <button onClick={() => void remover(t)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={13} /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            );
          })}
          {termos.length === 0 && <SectionCard title="Termos e Políticas"><p className="py-6 text-center text-sm text-neutral-400">Nenhuma versão cadastrada.</p></SectionCard>}
        </div>
      )}

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Versão de Termo/Política</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo *</label>
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoTermo })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {TIPOS_TERMO.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Versão *</label>
                <input value={form.versao} onChange={(e) => setForm({ ...form, versao: e.target.value })} placeholder="Ex: 2.1" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data *</label>
                <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Responsável *</label>
                <input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-sm text-neutral-300">
                  <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} className="h-4 w-4 accent-[#0055FF]" />
                  Definir como versão vigente (desativa as anteriores deste tipo)
                </label>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Conteúdo (texto exibido no aplicativo)</label>
              <textarea
                rows={8}
                value={form.conteudo}
                onChange={(e) => setForm({ ...form, conteudo: e.target.value })}
                placeholder="Cole aqui o texto integral do documento. É esta versão em texto que o motorista lê dentro do app — o arquivo anexado abaixo fica só no acervo jurídico."
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
              />
            </div>
            <UploadArea label="Arquivo" value={form.arquivo} nomeArquivo={form.arquivoNome}
              onChange={(dataUrl, nome) => setForm({ ...form, arquivo: dataUrl, arquivoNome: nome })}
              onClear={() => setForm({ ...form, arquivo: null, arquivoNome: null })} />
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.versao.trim() || !form.responsavel.trim() || !form.data} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TermosPoliticas;
