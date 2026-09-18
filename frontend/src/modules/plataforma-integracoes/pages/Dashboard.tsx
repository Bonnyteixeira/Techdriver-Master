import React, { useEffect, useMemo, useState } from "react";
import { Plug, CreditCard, Cable, ServerCog, MessageCircle, MapPinned, Brain, Clock3 } from "lucide-react";
import { settingsService } from "../../../services/settings.service";
import { fmtDateTime } from "../../../lib/utils";
import {
  whatsappService, integracoesIaService, aplicativoMobileService,
  ConfigWhatsApp, IntegracaoIA, AplicativoMobileConfig,
} from "../../../services/plataforma-integracoes-mock.service";
// Achado real (Auditoria Enterprise Platinum): o Dashboard lia gateways do
// serviço legado (blob JSON em `settings`, nunca escrito por ninguém desde
// que a tela real de Gateways migrou pro backend payment-providers) — os
// tiles "Gateways Ativos"/"Status Gateways" nunca refletiam os gateways de
// verdade. Corrigido pra usar o mesmo serviço real que a tela de Gateways.
import { gatewaysService, Gateway } from "../../../services/payment-providers.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, StatTile, StatusBadge, StatusGeral } from "../components/shared";

const PlataformaDashboard: React.FC = () => {
  const [mapsKey, setMapsKey] = useState<string | null>(null);
  const [servidorOk, setServidorOk] = useState<boolean | null>(null);
  const [whatsapp, setWhatsapp] = useState<ConfigWhatsApp | null>(null);
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [ias, setIas] = useState<IntegracaoIA[]>([]);
  const [app, setApp] = useState<AplicativoMobileConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    settingsService.getAll()
      .then((s) => { setMapsKey(s.GOOGLE_MAPS_API_KEY || null); setServidorOk(true); })
      .catch(() => setServidorOk(false));
    Promise.all([
      whatsappService.get(), gatewaysService.list(), integracoesIaService.list(), aplicativoMobileService.get(),
    ]).then(([wa, gw, ia, ap]) => { setWhatsapp(wa); setGateways(gw); setIas(ia); setApp(ap); }).finally(() => setLoading(false));
  }, []);

  const gatewaysAtivos = gateways.filter((g) => g.status === "ATIVO").length;
  const iasAtivas = ias.filter((i) => i.status === "ATIVO").length;

  const integracoesAtivas = (mapsKey ? 1 : 0) + (whatsapp?.status === "CONECTADO" ? 1 : 0) + gatewaysAtivos + iasAtivas;
  const servicosOnline = [!!mapsKey, whatsapp?.status === "CONECTADO", iasAtivas > 0, gatewaysAtivos > 0].filter(Boolean).length;

  const ultimaSincronizacao = useMemo(() => {
    const datas = [
      whatsapp?.ultimaConexao, app?.publicadoEm,
      ...gateways.map((g) => g.ultimoTeste), ...ias.map((i) => i.ultimoTeste),
    ].filter((d): d is string => !!d).map((d) => new Date(d).getTime());
    return datas.length > 0 ? new Date(Math.max(...datas)).toISOString() : null;
  }, [whatsapp, app, gateways, ias]);

  const statusGoogleMaps: StatusGeral = mapsKey ? "OPERACIONAL" : "FALHA";
  const statusWhatsapp: StatusGeral = whatsapp?.status === "CONECTADO" ? "OPERACIONAL" : whatsapp?.status === "CONECTANDO" ? "ATENCAO" : "FALHA";
  const statusIa: StatusGeral = iasAtivas > 0 ? "OPERACIONAL" : ias.length > 0 ? "ATENCAO" : "FALHA";
  const statusGateways: StatusGeral = gatewaysAtivos > 0 ? "OPERACIONAL" : gateways.length > 0 ? "ATENCAO" : "FALHA";
  const statusApp: StatusGeral = app?.publicadoEm ? "OPERACIONAL" : (app?.splashUrl || app?.welcomeUrl) ? "ATENCAO" : "FALHA";
  const statusServidor: StatusGeral = servidorOk === null ? "ATENCAO" : servidorOk ? "OPERACIONAL" : "FALHA";

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Plataforma & Integrações" subtitle="Centro tecnológico da TechDriver — infraestrutura, integrações externas e governança técnica." />
      <PlataformaTopNav />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Plug size={18} />} label="Integrações Ativas" value={loading ? "—" : integracoesAtivas} accent="text-emerald-400" />
        <StatTile icon={<CreditCard size={18} />} label="Gateways Ativos" value={loading ? "—" : gatewaysAtivos} accent="text-[#3C82FF]" />
        <StatTile icon={<Cable size={18} />} label="Integrações de IA Ativas" value={loading ? "—" : iasAtivas} accent="text-purple-400" />
        <StatTile icon={<ServerCog size={18} />} label="Serviços Online" value={loading ? "—" : `${servicosOnline}/4`} accent="text-sky-400" />
        <StatTile icon={<MessageCircle size={18} />} label="Status WhatsApp" value={loading ? "—" : <StatusBadge status={statusWhatsapp} />} />
        <StatTile icon={<MapPinned size={18} />} label="Status Google Maps" value={loading ? "—" : <StatusBadge status={statusGoogleMaps} />} />
        <StatTile icon={<Brain size={18} />} label="Status IA" value={loading ? "—" : <StatusBadge status={statusIa} />} />
        <StatTile icon={<Clock3 size={18} />} label="Última Sincronização" value={loading ? "—" : ultimaSincronizacao ? fmtDateTime(ultimaSincronizacao) : "—"} accent="text-amber-400" />
      </div>

      <SectionCard title="Resumo Técnico" description="Status geral de cada serviço integrado à plataforma.">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { label: "Google Maps", status: statusGoogleMaps },
            { label: "WhatsApp", status: statusWhatsapp },
            { label: "Inteligência Artificial", status: statusIa },
            { label: "Gateways de Pagamento", status: statusGateways },
            { label: "Aplicativo Mobile", status: statusApp },
            { label: "Servidor", status: statusServidor },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
              <span className="text-sm font-medium text-white">{item.label}</span>
              {loading ? <span className="text-xs text-neutral-500">—</span> : <StatusBadge status={item.status} />}
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};

export default PlataformaDashboard;
