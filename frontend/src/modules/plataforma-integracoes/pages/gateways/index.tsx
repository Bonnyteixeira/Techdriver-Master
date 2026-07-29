import React, { useEffect, useState } from "react";
import { CheckCircle2, Link2, Plus, RefreshCw, Trash2, XCircle } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Textarea } from "../../../../components/ui/textarea";
import { Checkbox } from "../../../../components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { fmtDateTime } from "../../../../lib/utils";
import {
  gatewaysService, catalogoProvedores, Gateway, SERVICOS_GATEWAY, ServicoGateway, CatalogoProvedor,
} from "../../../../services/payment-providers.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ConfirmarSenhaModal } from "../../components/shared";

const STATUS_CFG: Record<Gateway["status"], string> = {
  ATIVO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  INATIVO: "text-neutral-400 bg-neutral-800 border-neutral-700",
  ERRO: "text-red-300 bg-red-500/10 border-red-800/40",
};

const VAZIO = {
  nome: "", fornecedor: "", ambiente: "Sandbox" as Gateway["ambiente"],
  publicKey: "", secretKey: "", accessToken: "", webhookSecret: "", urlCallback: "",
  descricao: "", servicos: [] as ServicoGateway[], certificado: "", chavePix: "",
};

// Grade dinâmica de gateways — mesmo componente usado em Plataforma &
// Integrações (Matriz, tenantId omitido = escopo global/default) e dentro do
// wizard de cadastro de franquia (tenantId = franquia sendo criada/editada).
// RN oficial: implementação reutilizável, nunca uma versão pra Matriz e outra
// pra franquia.
const Gateways: React.FC<{ tenantId?: string; embedded?: boolean }> = ({ tenantId, embedded }) => {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [catalogo, setCatalogo] = useState<CatalogoProvedor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [testando, setTestando] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const carregar = () => {
    setLoading(true);
    Promise.all([gatewaysService.list(tenantId), catalogoProvedores()])
      .then(([g, c]) => { setGateways(g); setCatalogo(c); })
      .finally(() => setLoading(false));
  };
  useEffect(carregar, [tenantId]);

  const toggleServico = (s: ServicoGateway) => setForm((f) => ({ ...f, servicos: f.servicos.includes(s) ? f.servicos.filter((x) => x !== s) : [...f.servicos, s] }));

  const criar = async () => {
    if (!form.nome.trim() || !form.fornecedor.trim()) return;
    await gatewaysService.create(form, tenantId);
    setShowForm(false);
    setForm(VAZIO);
    carregar();
  };

  const testar = async (id: string) => {
    setTestando(id);
    await gatewaysService.testar(id);
    setTestando(null);
    carregar();
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover este gateway?")) return;
    await gatewaysService.remove(id);
    carregar();
  };

  const copiarWebhook = (g: Gateway) => {
    const url = `${window.location.origin}/api/v1/webhooks/${g.fornecedor.toLowerCase()}/${g.id}`;
    navigator.clipboard.writeText(url);
    window.alert(`URL de callback copiada — cadastre no painel do provedor (${g.fornecedor}):\n${url}`);
  };

  return (
    <div className={embedded ? "space-y-4" : "space-y-4 p-6 text-white"}>
      {!embedded && (
        <>
          <PlataformaPageHeader
            title="Gateways de Pagamento"
            subtitle="A plataforma suporta múltiplos gateways simultaneamente — cada tenant escolhe os seus."
            helpKey="plataforma_integracoes.gateways"
            actions={<button onClick={() => setShowForm((v) => !v)} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={15} /> Novo Gateway</button>}
          />
          <PlataformaTopNav />
        </>
      )}
      {embedded && (
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Gateways Configurados</h2>
            <p className="text-xs text-neutral-500">Cadastre quantos gateways forem necessários — o roteamento decide qual usar por operação.</p>
          </div>
          <button onClick={() => setShowForm((v) => !v)} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={15} /> Novo Gateway</button>
        </div>
      )}

      {showForm && (
        <SectionCard title="Novo Gateway">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Nome do Gateway *</label>
              <Input value={form.nome} onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} placeholder="Ex.: Mercado Pago Principal" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Tipo do Gateway *</label>
              <Select value={form.fornecedor} onValueChange={(v) => setForm((f) => ({ ...f, fornecedor: v }))}>
                <SelectTrigger><SelectValue placeholder="Selecione o provedor" /></SelectTrigger>
                <SelectContent side="bottom" avoidCollisions={false}>
                  {catalogo.map((p) => <SelectItem key={p.code} value={p.code}>{p.nome}{!p.implementado ? " (só teste de conectividade)" : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Ambiente</label>
              <Select value={form.ambiente} onValueChange={(v) => setForm((f) => ({ ...f, ambiente: v as Gateway["ambiente"] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sandbox">Sandbox</SelectItem>
                  <SelectItem value="Produção">Produção</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Input label="Public Key" value={form.publicKey} onChange={(e) => setForm((f) => ({ ...f, publicKey: e.target.value }))} />
            <Input label="Secret Key" type="password" value={form.secretKey} onChange={(e) => setForm((f) => ({ ...f, secretKey: e.target.value }))} />
            <Input label="Access Token" type="password" value={form.accessToken} onChange={(e) => setForm((f) => ({ ...f, accessToken: e.target.value }))} />
            <Input label="Webhook Secret" type="password" value={form.webhookSecret} onChange={(e) => setForm((f) => ({ ...f, webhookSecret: e.target.value }))} />
            <Input label="Chave Pix (só Efí)" value={form.chavePix} onChange={(e) => setForm((f) => ({ ...f, chavePix: e.target.value }))} />
            <div className="sm:col-span-2"><Textarea label="Certificado mTLS em base64 — .p12 (só Efí)" rows={2} value={form.certificado} onChange={(e) => setForm((f) => ({ ...f, certificado: e.target.value }))} /></div>
            <div className="sm:col-span-2"><Textarea label="Observações" rows={2} value={form.descricao} onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))} /></div>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-xs uppercase tracking-[0.15em] text-neutral-500">Serviços Disponíveis</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SERVICOS_GATEWAY.map((s) => (
                <label key={s} className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-xs text-neutral-300">
                  <Checkbox checked={form.servicos.includes(s)} onCheckedChange={() => toggleServico(s)} /> {s}
                </label>
              ))}
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button onClick={() => setConfirmando(true)} disabled={!form.nome.trim() || !form.fornecedor.trim()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">Salvar</button>
            <button onClick={() => { setShowForm(false); setForm(VAZIO); }} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
          </div>
        </SectionCard>
      )}

      <SectionCard title="Gateways Cadastrados" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Fornecedor</th><th className="px-4 py-3">Ambiente</th><th className="px-4 py-3">Serviços</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Último Teste</th><th className="px-4 py-3 text-right">Ações</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : gateways.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum gateway cadastrado.</td></tr>
              ) : gateways.map((g) => (
                <tr key={g.id} className="border-b border-neutral-800 hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-semibold text-white">{g.nome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{catalogo.find((p) => p.code === g.fornecedor)?.nome ?? g.fornecedor}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{g.ambiente}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{g.servicos.join(", ") || "—"}</td>
                  <td className="px-4 py-2.5"><span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[g.status]}`}>{g.status === "ATIVO" ? <CheckCircle2 size={11} /> : <XCircle size={11} />} {g.status}</span></td>
                  <td className="px-4 py-2.5 text-neutral-500">{g.ultimoTeste ? fmtDateTime(g.ultimoTeste) : "—"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => void testar(g.id)} disabled={testando === g.id} className="flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-neutral-300 hover:bg-neutral-700 disabled:opacity-50"><RefreshCw size={11} className={testando === g.id ? "animate-spin" : ""} /> Testar Integração</button>
                      <button onClick={() => copiarWebhook(g)} title="Copiar URL de callback do webhook" className="rounded-lg p-1.5 text-neutral-500 hover:text-blue-400"><Link2 size={14} /></button>
                      <button onClick={() => void remover(g.id)} className="rounded-lg p-1.5 text-neutral-500 hover:text-red-400"><Trash2 size={14} /></button>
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
          modulo="Gateways de Pagamento"
          acao={`Cadastrou o gateway "${form.nome}"`}
          onCancel={() => setConfirmando(false)}
          onConfirmed={() => { setConfirmando(false); void criar(); }}
        />
      )}
    </div>
  );
};

export default Gateways;
