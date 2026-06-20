import { useState } from "react";
import { MessageCircle, Clock, CheckCircle, AlertCircle, Send } from "lucide-react";
import { fmtDateTime } from "../../../../../lib/utils";

type StatusTicket = "ABERTO" | "EM_ATENDIMENTO" | "RESOLVIDO" | "FECHADO";
type Prioridade   = "BAIXA" | "MEDIA" | "ALTA" | "CRITICA";

interface Ticket {
  id: string;
  cliente: string;
  assunto: string;
  prioridade: Prioridade;
  status: StatusTicket;
  criado: string;
  sla: string;
}

const tickets: Ticket[] = [
  { id: "T001", cliente: "TaxiNow Corp",     assunto: "Plataforma fora do ar — Urgente",           prioridade: "CRITICA", status: "EM_ATENDIMENTO", criado: "2026-06-13T07:12:00", sla: "4h" },
  { id: "T002", cliente: "MotoFácil App",     assunto: "Erro no cálculo de tarifa dinâmica",        prioridade: "ALTA",    status: "ABERTO",         criado: "2026-06-13T09:00:00", sla: "8h" },
  { id: "T003", cliente: "RideGo Startup",    assunto: "Dúvida integração API de pagamento",        prioridade: "MEDIA",   status: "EM_ATENDIMENTO", criado: "2026-06-12T14:30:00", sla: "24h" },
  { id: "T004", cliente: "CabApp Brasil",     assunto: "Solicitar relatório personalizado",         prioridade: "BAIXA",   status: "RESOLVIDO",      criado: "2026-06-11T10:00:00", sla: "48h" },
  { id: "T005", cliente: "EntregaRápida ME",  assunto: "Configurar nova cidade no app",             prioridade: "MEDIA",   status: "ABERTO",         criado: "2026-06-13T11:45:00", sla: "24h" },
];

const statusCfg: Record<StatusTicket, { cls: string; Icon: React.ElementType; label: string }> = {
  ABERTO:         { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",    Icon: MessageCircle, label: "Aberto" },
  EM_ATENDIMENTO: { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", Icon: Clock,         label: "Em atendimento" },
  RESOLVIDO:      { cls: "text-green-400 bg-green-900/20 border-green-800/40", Icon: CheckCircle,   label: "Resolvido" },
  FECHADO:        { cls: "text-neutral-500 bg-neutral-800 border-neutral-700", Icon: CheckCircle,   label: "Fechado" },
};

const priorCfg: Record<Prioridade, string> = {
  CRITICA: "text-red-400 bg-red-900/20 border-red-800/40",
  ALTA:    "text-orange-400 bg-orange-900/20 border-orange-800/40",
  MEDIA:   "text-amber-400 bg-amber-900/20 border-amber-800/40",
  BAIXA:   "text-neutral-400 bg-neutral-800 border-neutral-700",
};

const SuporteDedicado: React.FC = () => {
  const [resposta, setResposta] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null);

  const abertos   = tickets.filter(t => t.status === "ABERTO" || t.status === "EM_ATENDIMENTO").length;
  const criticos  = tickets.filter(t => t.prioridade === "CRITICA").length;
  const resolvidos = tickets.filter(t => t.status === "RESOLVIDO" || t.status === "FECHADO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Suporte Dedicado White Label</h2>
        <p className="text-neutral-400 text-sm mt-1">SLA, tickets e indicadores de atendimento a clientes White Label.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertCircle size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Abertos</p></div>
          <p className="text-2xl font-bold text-amber-400">{abertos}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertCircle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Críticos</p></div>
          <p className="text-2xl font-bold text-red-400">{criticos}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Resolvidos</p></div>
          <p className="text-2xl font-bold text-green-400">{resolvidos}</p>
        </div>
      </div>

      <div className="space-y-3">
        {tickets.map(t => {
          const sCfg = statusCfg[t.status];
          const SIcon = sCfg.Icon;
          const isSelected = selectedTicket === t.id;
          return (
            <div key={t.id} className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
              <button className="w-full text-left p-4" onClick={() => setSelectedTicket(isSelected ? null : t.id)}>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-mono text-neutral-500">{t.id}</span>
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold border ${priorCfg[t.prioridade]}`}>{t.prioridade}</span>
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold border ${sCfg.cls}`}><SIcon size={9} />{sCfg.label}</span>
                    </div>
                    <p className="font-semibold text-sm">{t.assunto}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{t.cliente} · {fmtDateTime(t.criado)} · SLA: {t.sla}</p>
                  </div>
                  <span className="text-neutral-600 ml-4">{isSelected ? "▲" : "▼"}</span>
                </div>
              </button>
              {isSelected && (
                <div className="border-t border-neutral-800 p-4">
                  <p className="text-xs text-neutral-500 mb-3">Responder ao ticket {t.id}:</p>
                  <textarea value={resposta} onChange={e => setResposta(e.target.value)} rows={3} placeholder="Descreva a ação ou resposta..." className="w-full px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none" />
                  <button className="mt-2 flex items-center gap-1 px-3 py-1.5 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
                    <Send size={11} /> Enviar Resposta
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SuporteDedicado;
