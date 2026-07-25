import React, { useEffect, useState } from "react";
import { CheckCircle2, QrCode, RefreshCw } from "lucide-react";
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

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

const QrCodePreview: React.FC<{ seed: string }> = ({ seed }) => {
  const modulos = 17;
  const bits = Array.from({ length: modulos * modulos }, (_, i) => (hashSeed(`${seed}-${i}`) % 5) < 2);
  return (
    <div className="mx-auto grid h-40 w-40 grid-cols-[repeat(17,1fr)] gap-[1px] rounded-lg bg-white p-2">
      {bits.map((on, i) => <div key={i} className={on ? "bg-neutral-950" : "bg-white"} />)}
    </div>
  );
};

const WhatsApp: React.FC = () => {
  const [config, setConfig] = useState<ConfigWhatsApp | null>(null);
  const [testando, setTestando] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { whatsappService.get().then(setConfig); }, []);

  const salvar = async () => {
    if (!config) return;
    const novo = await whatsappService.update(config);
    setConfig(novo);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  const gerarQrCode = async () => {
    setGerando(true);
    const novo = await whatsappService.gerarQrCode();
    setConfig(novo);
    setGerando(false);
  };

  const testarConexao = async () => {
    setTestando(true);
    const novo = await whatsappService.testarConexao();
    setConfig(novo);
    setTestando(false);
  };

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <PlataformaPageHeader title="WhatsApp" />
        <PlataformaTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="WhatsApp" subtitle="Canal oficial de comunicação da plataforma com motoristas e passageiros." helpKey="plataforma_integracoes.whatsapp" />
      <PlataformaTopNav />

      <SectionCard title="Tipo de Integração">
        <div className="flex flex-wrap gap-4">
          {(["API_OFICIAL", "QR_CODE"] as TipoIntegracaoWhatsApp[]).map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="radio" checked={config.tipo === t} onChange={() => setConfig({ ...config, tipo: t })} className="h-4 w-4 accent-[#0055FF]" />
              {t === "API_OFICIAL" ? "API Oficial" : "QR Code"}
            </label>
          ))}
        </div>
      </SectionCard>

      {config.tipo === "API_OFICIAL" ? (
        <SectionCard title="Integração por API">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Fornecedor</label>
              <Select value={config.fornecedor} onValueChange={(v) => setConfig({ ...config, fornecedor: v })}>
                <SelectTrigger><SelectValue placeholder="Selecione o fornecedor" /></SelectTrigger>
                <SelectContent>
                  {PROVEDORES_WHATSAPP.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Input label="API Key" type="password" value={config.apiKey} onChange={(e) => setConfig({ ...config, apiKey: e.target.value })} />
            <Input label="Webhook" value={config.webhook} onChange={(e) => setConfig({ ...config, webhook: e.target.value })} placeholder="https://..." helpKey="plataforma_integracoes.webhook" />
            <Input label="Número" value={config.numero} onChange={(e) => setConfig({ ...config, numero: e.target.value })} placeholder="+55 (11) 99999-9999" />
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="Integração por QR Code">
          <div className="flex flex-col items-center gap-3">
            {config.qrCodeGeradoEm ? <QrCodePreview seed={config.qrCodeGeradoEm} /> : (
              <div className="flex h-40 w-40 items-center justify-center rounded-lg border-2 border-dashed border-neutral-700 text-neutral-600"><QrCode size={32} /></div>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={() => void gerarQrCode()} disabled={gerando} className="flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50"><QrCode size={14} /> {config.qrCodeGeradoEm ? "Atualizar QR Code" : "Gerar QR Code"}</button>
            </div>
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
        <button onClick={() => void testarConexao()} disabled={testando} className="flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"><RefreshCw size={14} className={testando ? "animate-spin" : ""} /> Testar Conexão</button>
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
