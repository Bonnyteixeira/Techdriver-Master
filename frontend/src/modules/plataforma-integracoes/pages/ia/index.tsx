import React, { useEffect, useState } from "react";
import { CheckCircle2, Plus, RefreshCw, Trash2, XCircle } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { fmtDateTime } from "../../../../lib/utils";
import { integracoesIaService, IntegracaoIA, PROVEDORES_IA } from "../../../../services/plataforma-integracoes-mock.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ConfirmarSenhaModal } from "../../components/shared";

const STATUS_CFG: Record<IntegracaoIA["status"], string> = {
  ATIVO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  INATIVO: "text-neutral-400 bg-neutral-800 border-neutral-700",
  ERRO: "text-red-300 bg-red-500/10 border-red-800/40",
};

const VAZIO = { nome: "", fornecedor: PROVEDORES_IA[0] as string, apiKey: "", modelo: "" };

const InteligenciaArtificial: React.FC = () => {
  const [lista, setLista] = useState<IntegracaoIA[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [testando, setTestando] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const carregar = () => { setLoading(true); integracoesIaService.list().then(setLista).finally(() => setLoading(false)); };
  useEffect(carregar, []);

  const criar = async () => {
    if (!form.nome.trim() || !form.apiKey.trim()) return;
    await integracoesIaService.create(form);
    setShowForm(false);
    setForm(VAZIO);
    carregar();
  };

  const testar = async (id: string) => {
    setTestando(id);
    await integracoesIaService.testar(id);
    setTestando(null);
    carregar();
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover esta integração?")) return;
    await integracoesIaService.remove(id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader
        title="Inteligência Artificial"
        subtitle="Cadastro dos provedores de IA utilizados pela plataforma."
        helpKey="plataforma_integracoes.ia"
        actions={<button onClick={() => setShowForm((v) => !v)} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={15} /> Nova Integração</button>}
      />
      <PlataformaTopNav />

      {showForm && (
        <SectionCard title="Nova Integração de IA">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input label="Nome da Integração *" value={form.nome} onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} placeholder="Ex: IA Insights — Produção" />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Fornecedor</label>
              <Select value={form.fornecedor} onValueChange={(v) => setForm((f) => ({ ...f, fornecedor: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROVEDORES_IA.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Input label="API Key *" type="password" value={form.apiKey} onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))} />
            <Input label="Modelo" value={form.modelo} onChange={(e) => setForm((f) => ({ ...f, modelo: e.target.value }))} placeholder="Ex: claude-sonnet-5, gpt-5.5" />
          </div>
          <div className="mt-4 flex gap-2">
            <button onClick={() => setConfirmando(true)} disabled={!form.nome.trim() || !form.apiKey.trim()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">Salvar</button>
            <button onClick={() => { setShowForm(false); setForm(VAZIO); }} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
          </div>
        </SectionCard>
      )}

      <SectionCard title="Integrações Cadastradas" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Fornecedor</th><th className="px-4 py-3">Modelo</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Último Teste</th><th className="px-4 py-3 text-right">Ações</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : lista.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma integração cadastrada.</td></tr>
              ) : lista.map((i) => (
                <tr key={i.id} className="border-b border-neutral-800 hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-semibold text-white">{i.nome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{i.fornecedor}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{i.modelo || "—"}</td>
                  <td className="px-4 py-2.5"><span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[i.status]}`}>{i.status === "ATIVO" ? <CheckCircle2 size={11} /> : <XCircle size={11} />} {i.status}</span></td>
                  <td className="px-4 py-2.5 text-neutral-500">{i.ultimoTeste ? fmtDateTime(i.ultimoTeste) : "—"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => void testar(i.id)} disabled={testando === i.id} className="flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-neutral-300 hover:bg-neutral-700 disabled:opacity-50"><RefreshCw size={11} className={testando === i.id ? "animate-spin" : ""} /> Testar</button>
                      <button onClick={() => void remover(i.id)} className="rounded-lg p-1.5 text-neutral-500 hover:text-red-400"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {confirmando && (
        <ConfirmarSenhaModal
          modulo="Inteligência Artificial"
          acao={`Cadastrou a integração de IA "${form.nome}"`}
          onCancel={() => setConfirmando(false)}
          onConfirmed={() => { setConfirmando(false); void criar(); }}
        />
      )}
    </div>
  );
};

export default InteligenciaArtificial;
