import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, QrCode, RefreshCw, XCircle } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { fmtDateTime } from "../../../../lib/utils";
import { whatsappService, ConfigWhatsApp, TipoIntegracaoWhatsApp, PROVEDORES_WHATSAPP } from "../../../../services/plataforma-integracoes-mock.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ConfirmarSenhaModal } from "../../components/shared";

const STATUS_CFG: Record<ConfigWhatsApp["status"], string> = {
  CONECTADO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  DESCONECTADO: "text-neutral-400 bg-neutral-800 border-neutral-700",
  CONECTANDO: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  ERRO: "text-red-300 bg-red-500/10 border-red-800/40",
};

const WhatsApp: React.FC = () => {
  const [config, setConfig] = useState<ConfigWhatsApp | null>(null);
  const [testando, setTestando] = useState(false);
  const [testeResultado, setTesteResultado] = useState<{ valid: boolean; message: string } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [qrImagem, setQrImagem] = useState<string | null>(null);
  const [qrMensagem, setQrMensagem] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const carregar = () => { whatsappService.get().then(setConfig); };
  useEffect(carregar, []);

  const salvar = async () => {
    if (!config) return;
    const novo = await whatsappService.update(config);
    setConfig(novo);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  // Do servidor só vêm os campos de STATUS — o resto continua sendo o que está
  // digitado na tela (ainda não salvo), senão a resposta apagaria o formulário.
  const aplicarStatus = (novo: ConfigWhatsApp) =>
    setConfig((c) => (c ? { ...c, status: novo.status, ultimaConexao: novo.ultimaConexao, instanceName: novo.instanceName } : novo));

  const gerarQrCode = async () => {
    if (!config) return;
    setGerando(true);
    setQrImagem(null);
    setQrMensagem(null);
    try {
      const { config: novo, qrCodeBase64, message } = await whatsappService.gerarQrCode(config);
      aplicarStatus(novo);
      setQrImagem(qrCodeBase64);
      setQrMensagem(message);
    } catch {
      setQrMensagem("Não foi possível gerar o QR Code agora — verifique sua conexão com o painel e tente de novo.");
    } finally {
      setGerando(false);
    }
  };

  const testarConexao = async () => {
    if (!config) return;
    setTestando(true);
    setTesteResultado(null);
    try {
      const novo = await whatsappService.testarConexao(config);
      aplicarStatus(novo);
      setTesteResultado({ valid: novo.status === "CONECTADO", message: novo.status === "CONECTADO" ? "Conexão confirmada." : `Não foi possível confirmar a conexão com ${config.fornecedor || "o provedor"}.` });
    } catch {
      setTesteResultado({ valid: false, message: "Não foi possível testar a conexão agora — tente de novo." });
    } finally {
      setTestando(false);
    }
  };

  // Enquanto há um QR pendente de leitura, consulta o status real da sessão a cada 4s.
  const pollingRef = useRef(false);
  const configRef = useRef(config);
  // Mantém a config mais recente para o polling, sem escrever na ref durante o render.
  useEffect(() => { configRef.current = config; }, [config]);
  useEffect(() => {
    if (config?.status !== "CONECTANDO" || !qrImagem || pollingRef.current) return;
    pollingRef.current = true;
    const interval = setInterval(() => {
      if (!configRef.current) return;
      void whatsappService.consultarStatusQr(configRef.current).then((status) => {
        if (status.connected) {
          setQrImagem(null);
          setQrMensagem("WhatsApp conectado. Clique em Salvar para manter esta integração (o código de verificação do cadastro sai por ela).");
          void whatsappService.get().then(aplicarStatus);
        }
      }).catch(() => {});
    }, 4000);
    return () => { clearInterval(interval); pollingRef.current = false; };
  }, [config?.status, qrImagem]);

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <PlataformaPageHeader title="WhatsApp" />
        <PlataformaTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  const suportaQr = config.fornecedor === "Evolution API" || config.fornecedor === "Z-API";

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="WhatsApp" subtitle="Canal oficial de comunicação da plataforma com motoristas e passageiros." helpKey="plataforma_integracoes.whatsapp" />
      <PlataformaTopNav />

      <SectionCard title="Tipo de Integração">
        <div className="flex flex-wrap gap-4">
          {(["API Key", "QR Code"] as TipoIntegracaoWhatsApp[]).map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="radio" checked={config.tipo === t} onChange={() => setConfig({ ...config, tipo: t })} className="h-4 w-4 accent-[#0055FF]" />
              {t}
            </label>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Provedor">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Provedor</label>
            <Select value={config.fornecedor} onValueChange={(v) => setConfig({ ...config, fornecedor: v })}>
              <SelectTrigger><SelectValue placeholder="Selecione o provedor" /></SelectTrigger>
              <SelectContent>
                {PROVEDORES_WHATSAPP.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Input label="Número Vinculado" value={config.numero} onChange={(e) => setConfig({ ...config, numero: e.target.value })} placeholder="+55 (11) 99999-9999" />
          <Input label="URL Base" value={config.urlBase} onChange={(e) => setConfig({ ...config, urlBase: e.target.value })} placeholder="https://api.exemplo.com" />
          <Input label="API Key" type="password" value={config.apiKey} onChange={(e) => setConfig({ ...config, apiKey: e.target.value })} />
          <Input label="Webhook (opcional)" value={config.webhook} onChange={(e) => setConfig({ ...config, webhook: e.target.value })} placeholder="https://..." helpKey="plataforma_integracoes.webhook" />
        </div>
      </SectionCard>

      {/* RN-038 / B-03 — o OTP do cadastro (passageiro/motorista) sai por esta
          integração (canal padrão, D4 revisada). Evolution API/Z-API mandam
          texto livre; a Meta só aceita template de AUTENTICAÇÃO aprovado. */}
      <SectionCard
        title="Código de verificação do cadastro (OTP)"
        description={config.fornecedor === "Meta Cloud API"
          ? "A Meta Cloud API só entrega o código por um template de autenticação aprovado no WhatsApp Manager. Sem estes campos o OTP não é enviado por esta integração."
          : config.fornecedor === "Evolution API" || config.fornecedor === "Z-API"
            ? "O código de verificação do cadastro é enviado como mensagem de texto por esta integração. Franquia com WhatsApp próprio usa o dela."
            : "Selecione Evolution API, Z-API ou Meta Cloud API para enviar o código de verificação do cadastro por WhatsApp."}
      >
        {config.fornecedor === "Meta Cloud API" && (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input label="Phone Number ID" value={config.metaPhoneNumberId} onChange={(e) => setConfig({ ...config, metaPhoneNumberId: e.target.value.replace(/\D/g, "") })} placeholder="ID do número no WhatsApp Manager" />
            <Input label="Nome do template de autenticação" value={config.otpTemplate} onChange={(e) => setConfig({ ...config, otpTemplate: e.target.value })} placeholder="techdriver_codigo" />
            <Input label="Idioma do template" value={config.otpTemplateIdioma} onChange={(e) => setConfig({ ...config, otpTemplateIdioma: e.target.value })} placeholder="pt_BR" />
            <label className="flex cursor-pointer items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={config.otpTemplateBotao} onChange={(e) => setConfig({ ...config, otpTemplateBotao: e.target.checked })} className="h-4 w-4 accent-[#0055FF]" />
              Template tem botão "copiar código"
            </label>
          </div>
        )}
      </SectionCard>

      {config.tipo === "API Key" ? (
        <SectionCard title="Testar Conexão" description="Valida a API Key contra o provedor real selecionado acima.">
          <button onClick={() => void testarConexao()} disabled={testando || !config.fornecedor.trim() || !config.apiKey.trim()} className="flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50">
            <RefreshCw size={14} className={testando ? "animate-spin" : ""} /> Testar Conexão
          </button>
          {testeResultado && (
            <p className={`mt-2 flex items-center gap-1 text-xs ${testeResultado.valid ? "text-emerald-400" : "text-red-400"}`}>
              {testeResultado.valid ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {testeResultado.message}
            </p>
          )}
        </SectionCard>
      ) : (
        <SectionCard title="Pareamento por QR Code" description={suportaQr ? undefined : `Pareamento por QR Code não é suportado pelo provedor "${config.fornecedor || "selecionado"}" — utilize Evolution API ou Z-API.`}>
          <div className="flex flex-col items-center gap-3">
            {qrImagem ? (
              <img src={qrImagem.startsWith("data:") ? qrImagem : `data:image/png;base64,${qrImagem}`} alt="QR Code do WhatsApp" className="h-48 w-48 rounded-lg bg-white p-2" />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-lg border-2 border-dashed border-neutral-700 text-neutral-600"><QrCode size={32} /></div>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={() => void gerarQrCode()} disabled={gerando || !suportaQr || !config.urlBase.trim() || !config.apiKey.trim()} className="flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">
                <QrCode size={14} className={gerando ? "animate-pulse" : ""} /> {gerando ? "Gerando..." : "Gerar QR Code"}
              </button>
            </div>
            {!qrMensagem && suportaQr && (!config.urlBase.trim() || !config.apiKey.trim()) && (
              <p className="text-xs text-amber-400">Preencha a URL Base e a API Key acima para gerar o QR Code.</p>
            )}
            {qrMensagem && <p className="text-xs text-neutral-400">{qrMensagem}</p>}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
              <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</p>
              <span className={`mt-1 inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[config.status]}`}>{config.status}</span>
            </div>
            <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
              <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Última Conexão</p>
              <p className="mt-1 text-white">{config.ultimaConexao ? fmtDateTime(config.ultimaConexao) : "—"}</p>
            </div>
          </div>
        </SectionCard>
      )}

      <div className="flex items-center gap-3">
        <button onClick={() => setConfirmando(true)} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">Salvar</button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Salvo com sucesso.</span>}
      </div>

      {confirmando && (
        <ConfirmarSenhaModal
          modulo="WhatsApp"
          acao="Atualizou a configuração de integração do WhatsApp"
          onCancel={() => setConfirmando(false)}
          onConfirmed={() => { setConfirmando(false); void salvar(); }}
        />
      )}
    </div>
  );
};

export default WhatsApp;
