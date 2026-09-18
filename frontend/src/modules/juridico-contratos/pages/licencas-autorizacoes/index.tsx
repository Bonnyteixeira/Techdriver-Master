import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Download, Paperclip } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { CategoriaSelect } from "../../../../components/ui/categoria-select";
import GlobalHelp from "../../../../components/help/GlobalHelp";
import {
  licencasService, Licenca, autorizacoesService, Autorizacao, calcularStatusVencimento,
} from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, StatusVencimentoBadge, UploadArea, exportarCsv, useJanelaVencimentoDias } from "../../components/shared";

const TIPOS_LICENCA = ["Alvará de Funcionamento", "Licença Ambiental", "Licença Sanitária", "Corpo de Bombeiros", "Licença Municipal", "Outros"];
const ESTADOS_BR = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

interface FormLicenca {
  nome: string; tipo: string; orgaoEmissor: string; numeroDocumento: string;
  cidade: string; estado: string; vinculacao: "Matriz" | "Franquia";
  dataEmissao: string; dataValidade: string; arquivo: string | null; arquivoNome: string | null;
}
const FORM_LICENCA_VAZIO: FormLicenca = {
  nome: "", tipo: "Alvará de Funcionamento", orgaoEmissor: "", numeroDocumento: "",
  cidade: "", estado: "SP", vinculacao: "Matriz",
  dataEmissao: "", dataValidade: "", arquivo: null, arquivoNome: null,
};

interface FormAutorizacao {
  nome: string; numero: string; orgaoEmissor: string; validade: string; arquivo: string | null; arquivoNome: string | null;
}
const FORM_AUTORIZACAO_VAZIO: FormAutorizacao = { nome: "", numero: "", orgaoEmissor: "", validade: "", arquivo: null, arquivoNome: null };

type Aba = "LICENCAS" | "AUTORIZACOES";

const LicencasAutorizacoes: React.FC = () => {
  const rede = useRedeVisao();
  const janela = useJanelaVencimentoDias(rede.tenantId);
  const [aba, setAba] = useState<Aba>("LICENCAS");
  const [licencas, setLicencas] = useState<Licenca[]>([]);
  const [autorizacoes, setAutorizacoes] = useState<Autorizacao[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalLicencaAberto, setModalLicencaAberto] = useState(false);
  const [editandoLicencaId, setEditandoLicencaId] = useState<string | null>(null);
  const [formLicenca, setFormLicenca] = useState<FormLicenca>(FORM_LICENCA_VAZIO);

  const [modalAutorizacaoAberto, setModalAutorizacaoAberto] = useState(false);
  const [editandoAutorizacaoId, setEditandoAutorizacaoId] = useState<string | null>(null);
  const [formAutorizacao, setFormAutorizacao] = useState<FormAutorizacao>(FORM_AUTORIZACAO_VAZIO);

  const carregar = () => {
    setLoading(true);
    Promise.all([licencasService.list(rede.tenantId), autorizacoesService.list(rede.tenantId)])
      .then(([l, a]) => { setLicencas(l); setAutorizacoes(a); })
      .finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovaLicenca = () => { setFormLicenca(FORM_LICENCA_VAZIO); setEditandoLicencaId(null); setModalLicencaAberto(true); };
  const abrirEdicaoLicenca = (l: Licenca) => {
    setFormLicenca({
      nome: l.nome, tipo: l.tipo, orgaoEmissor: l.orgaoEmissor, numeroDocumento: l.numeroDocumento ?? "",
      cidade: l.cidade, estado: l.estado, vinculacao: l.vinculacao,
      dataEmissao: l.dataEmissao, dataValidade: l.dataValidade, arquivo: l.arquivo ?? null, arquivoNome: l.arquivoNome ?? null,
    });
    setEditandoLicencaId(l.id);
    setModalLicencaAberto(true);
  };
  const salvarLicenca = async () => {
    if (!formLicenca.nome.trim() || !formLicenca.orgaoEmissor.trim() || !formLicenca.cidade.trim() || !formLicenca.dataValidade) return;
    const payload = {
      nome: formLicenca.nome.trim(), tipo: formLicenca.tipo, orgaoEmissor: formLicenca.orgaoEmissor.trim(),
      numeroDocumento: formLicenca.numeroDocumento.trim() || undefined, cidade: formLicenca.cidade.trim(), estado: formLicenca.estado,
      vinculacao: formLicenca.vinculacao, dataEmissao: formLicenca.dataEmissao, dataValidade: formLicenca.dataValidade,
      arquivo: formLicenca.arquivo, arquivoNome: formLicenca.arquivoNome,
    };
    if (editandoLicencaId) await licencasService.update(editandoLicencaId, payload);
    else await licencasService.create({ ...payload, tenantId: rede.tenantId ?? "" });
    setModalLicencaAberto(false);
    carregar();
  };
  const removerLicenca = async (l: Licenca) => {
    if (!window.confirm(`Excluir a licença "${l.nome}"?`)) return;
    await licencasService.remove(l.id);
    carregar();
  };

  const abrirNovaAutorizacao = () => { setFormAutorizacao(FORM_AUTORIZACAO_VAZIO); setEditandoAutorizacaoId(null); setModalAutorizacaoAberto(true); };
  const abrirEdicaoAutorizacao = (a: Autorizacao) => {
    setFormAutorizacao({ nome: a.nome, numero: a.numero ?? "", orgaoEmissor: a.orgaoEmissor, validade: a.validade, arquivo: a.arquivo ?? null, arquivoNome: a.arquivoNome ?? null });
    setEditandoAutorizacaoId(a.id);
    setModalAutorizacaoAberto(true);
  };
  const salvarAutorizacao = async () => {
    if (!formAutorizacao.nome.trim() || !formAutorizacao.orgaoEmissor.trim() || !formAutorizacao.validade) return;
    const payload = {
      nome: formAutorizacao.nome.trim(), numero: formAutorizacao.numero.trim() || undefined, orgaoEmissor: formAutorizacao.orgaoEmissor.trim(),
      validade: formAutorizacao.validade, arquivo: formAutorizacao.arquivo, arquivoNome: formAutorizacao.arquivoNome,
    };
    if (editandoAutorizacaoId) await autorizacoesService.update(editandoAutorizacaoId, payload);
    else await autorizacoesService.create({ ...payload, tenantId: rede.tenantId ?? "" });
    setModalAutorizacaoAberto(false);
    carregar();
  };
  const removerAutorizacao = async (a: Autorizacao) => {
    if (!window.confirm(`Excluir a autorização "${a.nome}"?`)) return;
    await autorizacoesService.remove(a.id);
    carregar();
  };

  const exportar = () => {
    if (aba === "LICENCAS") {
      const header = ["Nome", "Tipo", "Órgão Emissor", "Cidade/UF", "Validade", "Status"];
      const rows = licencas.map((l) => [l.nome, l.tipo, l.orgaoEmissor, `${l.cidade}/${l.estado}`, fmtDate(l.dataValidade), calcularStatusVencimento(l.dataValidade, janela)]);
      exportarCsv("licencas-juridico", header, rows);
    } else {
      const header = ["Nome", "Número", "Órgão Emissor", "Validade", "Status"];
      const rows = autorizacoes.map((a) => [a.nome, a.numero ?? "—", a.orgaoEmissor, fmtDate(a.validade), calcularStatusVencimento(a.validade, janela)]);
      exportarCsv("autorizacoes-juridico", header, rows);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Licenças e Autorizações"
        subtitle="Controle de licenças municipais/estaduais e autorizações de operação."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={aba === "LICENCAS" ? abrirNovaLicenca : abrirNovaAutorizacao} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> {aba === "LICENCAS" ? "Nova Licença" : "Nova Autorização"}</button>
          </>
        }
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      <div className="flex gap-1.5">
        <button onClick={() => setAba("LICENCAS")} className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${aba === "LICENCAS" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>Licenças ({licencas.length})</button>
        <button onClick={() => setAba("AUTORIZACOES")} className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${aba === "AUTORIZACOES" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>Autorizações ({autorizacoes.length})</button>
      </div>

      {aba === "LICENCAS" ? (
        <SectionCard title="Licenças" className="!p-0" helpKey="juridico_contratos.licencas">
          <div className="overflow-x-auto rounded-xl">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr>
                  <th className="px-4 py-3">Nome</th><th className="px-4 py-3">Tipo</th><th className="px-4 py-3">Órgão Emissor</th>
                  <th className="px-4 py-3">Cidade/UF</th><th className="px-4 py-3">Validade</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Ações</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
                ) : licencas.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma licença cadastrada.</td></tr>
                ) : licencas.map((l) => (
                  <tr key={l.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                    <td className="px-4 py-2.5 align-middle font-semibold text-white"><span className="flex items-center gap-1.5">{l.nome} {l.arquivo && <Paperclip size={12} className="text-neutral-500" />}</span></td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{l.tipo}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{l.orgaoEmissor}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{l.cidade}/{l.estado}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(l.dataValidade)}</td>
                    <td className="px-4 py-2.5 align-middle"><StatusVencimentoBadge status={calcularStatusVencimento(l.dataValidade, janela)} /></td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex gap-1.5">
                        <button onClick={() => abrirEdicaoLicenca(l)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                        <button onClick={() => void removerLicenca(l)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="Autorizações" className="!p-0">
          <div className="overflow-x-auto rounded-xl">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Número</th><th className="px-4 py-3">Órgão Emissor</th><th className="px-4 py-3">Validade</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Ações</th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
                ) : autorizacoes.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma autorização cadastrada.</td></tr>
                ) : autorizacoes.map((a) => (
                  <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                    <td className="px-4 py-2.5 align-middle font-semibold text-white"><span className="flex items-center gap-1.5">{a.nome} {a.arquivo && <Paperclip size={12} className="text-neutral-500" />}</span></td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{a.numero ?? "—"}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{a.orgaoEmissor}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(a.validade)}</td>
                    <td className="px-4 py-2.5 align-middle"><StatusVencimentoBadge status={calcularStatusVencimento(a.validade, janela)} /></td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex gap-1.5">
                        <button onClick={() => abrirEdicaoAutorizacao(a)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                        <button onClick={() => void removerAutorizacao(a)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      <Dialog open={modalLicencaAberto} onOpenChange={setModalLicencaAberto}>
        <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editandoLicencaId ? "Editar Licença" : "Nova Licença"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
                <input value={formLicenca.nome} onChange={(e) => setFormLicenca({ ...formLicenca, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo *</label>
                <CategoriaSelect value={formLicenca.tipo} onChange={(v) => setFormLicenca({ ...formLicenca, tipo: v })} opcoes={TIPOS_LICENCA} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Órgão Emissor *</label>
                <input value={formLicenca.orgaoEmissor} onChange={(e) => setFormLicenca({ ...formLicenca, orgaoEmissor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Número do Documento</label>
                <input value={formLicenca.numeroDocumento} onChange={(e) => setFormLicenca({ ...formLicenca, numeroDocumento: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Vinculação *</label>
                <select value={formLicenca.vinculacao} onChange={(e) => setFormLicenca({ ...formLicenca, vinculacao: e.target.value as "Matriz" | "Franquia" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="Matriz">Matriz</option><option value="Franquia">Franquia</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade *</label>
                <input value={formLicenca.cidade} onChange={(e) => setFormLicenca({ ...formLicenca, cidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Estado *</label>
                <select value={formLicenca.estado} onChange={(e) => setFormLicenca({ ...formLicenca, estado: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {ESTADOS_BR.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data de Emissão</label>
                <input type="date" value={formLicenca.dataEmissao} onChange={(e) => setFormLicenca({ ...formLicenca, dataEmissao: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs uppercase tracking-[0.15em] text-neutral-400">
                  Data de Validade *
                  <GlobalHelp helpKey="juridico_contratos.validade" />
                </label>
                <input type="date" value={formLicenca.dataValidade} onChange={(e) => setFormLicenca({ ...formLicenca, dataValidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <UploadArea label="Arquivo da Licença" value={formLicenca.arquivo} nomeArquivo={formLicenca.arquivoNome}
              onChange={(dataUrl, nome) => setFormLicenca({ ...formLicenca, arquivo: dataUrl, arquivoNome: nome })}
              onClear={() => setFormLicenca({ ...formLicenca, arquivo: null, arquivoNome: null })} />
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalLicencaAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!formLicenca.nome.trim() || !formLicenca.orgaoEmissor.trim() || !formLicenca.cidade.trim() || !formLicenca.dataValidade} onClick={() => void salvarLicenca()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={modalAutorizacaoAberto} onOpenChange={setModalAutorizacaoAberto}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editandoAutorizacaoId ? "Editar Autorização" : "Nova Autorização"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
                <input value={formAutorizacao.nome} onChange={(e) => setFormAutorizacao({ ...formAutorizacao, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Número</label>
                <input value={formAutorizacao.numero} onChange={(e) => setFormAutorizacao({ ...formAutorizacao, numero: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Órgão Emissor *</label>
                <input value={formAutorizacao.orgaoEmissor} onChange={(e) => setFormAutorizacao({ ...formAutorizacao, orgaoEmissor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs uppercase tracking-[0.15em] text-neutral-400">
                  Validade *
                  <GlobalHelp helpKey="juridico_contratos.validade" />
                </label>
                <input type="date" value={formAutorizacao.validade} onChange={(e) => setFormAutorizacao({ ...formAutorizacao, validade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <UploadArea label="Arquivo da Autorização" value={formAutorizacao.arquivo} nomeArquivo={formAutorizacao.arquivoNome}
              onChange={(dataUrl, nome) => setFormAutorizacao({ ...formAutorizacao, arquivo: dataUrl, arquivoNome: nome })}
              onClear={() => setFormAutorizacao({ ...formAutorizacao, arquivo: null, arquivoNome: null })} />
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAutorizacaoAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!formAutorizacao.nome.trim() || !formAutorizacao.orgaoEmissor.trim() || !formAutorizacao.validade} onClick={() => void salvarAutorizacao()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default LicencasAutorizacoes;
