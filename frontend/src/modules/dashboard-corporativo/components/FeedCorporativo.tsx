import React, { useEffect, useMemo, useState } from "react";
import {
  ShieldAlert, AlertTriangle, Bell, Car, MapPin, Building2, FileSignature, Megaphone, ServerCog, Rocket,
  List as ListIcon, LayoutGrid,
} from "lucide-react";
import { fmtDateTime } from "../../../lib/utils";
import type { AlertaInteligente, AtividadeRecente } from "../../../services/dashboard-corporativo.service";

const ALERTAS_VIEW_KEY = "dashboard-corp:alertas:view";
const lerAlertasView = (): "cards" | "lista" => {
  try { return localStorage.getItem(ALERTAS_VIEW_KEY) === "lista" ? "lista" : "cards"; } catch { return "cards"; }
};

/* ─────────────────────────── Alertas Inteligentes ───────────────────────── */

type Sev = AlertaInteligente["tipo"];
const SEVERIDADE: Record<Sev, { label: string; cor: string; icon: React.ComponentType<{ size?: number }>; ordem: number }> = {
  CRITICO: { label: "Crítico", cor: "#EF4444", icon: ShieldAlert, ordem: 0 },
  ALTO:    { label: "Alto",    cor: "#F97316", icon: AlertTriangle, ordem: 1 },
  MEDIO:   { label: "Médio",   cor: "#F59E0B", icon: Bell, ordem: 2 },
};

export const AlertasInteligentes: React.FC<{ alertas: AlertaInteligente[] }> = ({ alertas }) => {
  const [view, setView] = useState<"cards" | "lista">(lerAlertasView);
  useEffect(() => { try { localStorage.setItem(ALERTAS_VIEW_KEY, view); } catch { /* ignore */ } }, [view]);

  const ordenados = useMemo(
    () => [...alertas].sort((a, b) => SEVERIDADE[a.tipo].ordem - SEVERIDADE[b.tipo].ordem),
    [alertas],
  );
  const tally = useMemo(() => {
    const c: Record<Sev, number> = { CRITICO: 0, ALTO: 0, MEDIO: 0 };
    alertas.forEach((a) => { c[a.tipo] += 1; });
    return c;
  }, [alertas]);

  if (alertas.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400"><Bell size={20} /></span>
        <p className="text-sm font-semibold text-neutral-300">Nenhum alerta ativo</p>
        <p className="text-xs text-neutral-500">A operação está dentro dos parâmetros monitorados.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(SEVERIDADE) as Sev[]).filter((s) => tally[s] > 0).map((s) => {
            const cfg = SEVERIDADE[s];
            return (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold"
                style={{ borderColor: `${cfg.cor}44`, backgroundColor: `${cfg.cor}12`, color: cfg.cor }}
              >
                <cfg.icon size={12} />
                {tally[s]} {cfg.label.toLowerCase()}{tally[s] > 1 ? "s" : ""}
              </span>
            );
          })}
        </div>
        <div className="flex shrink-0 overflow-hidden rounded-lg border border-neutral-700">
          {([["cards", <LayoutGrid size={14} key="c" />], ["lista", <ListIcon size={14} key="l" />]] as const).map(([v, icon]) => (
            <button
              key={v}
              onClick={() => setView(v)}
              aria-pressed={view === v}
              title={v === "cards" ? "Ver como cards" : "Ver como lista"}
              className={`px-2.5 py-1.5 transition ${view === v ? "bg-blue-600 text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"}`}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>

      {view === "cards" ? (
        <div className="grid gap-2.5 lg:grid-cols-2">
          {ordenados.map((a) => {
            const cfg = SEVERIDADE[a.tipo];
            return (
              <div
                key={a.id}
                className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950/40 p-3.5 transition-all hover:border-neutral-700"
              >
                <span className="absolute inset-y-0 left-0 w-1" style={{ background: `linear-gradient(to bottom, ${cfg.cor}, ${cfg.cor}55)` }} />
                <div className="flex gap-3 pl-2">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${cfg.cor}1A`, color: cfg.cor }}>
                    <cfg.icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: cfg.cor }}>{cfg.label}</span>
                    <p className="mt-0.5 text-sm font-semibold text-white">{a.titulo}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-neutral-400">{a.descricao}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-neutral-800">
          {ordenados.map((a) => {
            const cfg = SEVERIDADE[a.tipo];
            return (
              <div
                key={a.id}
                className="group relative flex items-center gap-3 border-b border-neutral-800/70 py-3 pl-4 pr-4 transition-colors last:border-0 hover:bg-neutral-800/25"
              >
                <span className="absolute inset-y-2 left-0 w-1 rounded-r" style={{ background: `linear-gradient(to bottom, ${cfg.cor}, ${cfg.cor}55)` }} />
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${cfg.cor}1A`, color: cfg.cor }}>
                  <cfg.icon size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{a.titulo}</p>
                  <p className="truncate text-xs text-neutral-400">{a.descricao}</p>
                </div>
                <span
                  className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em]"
                  style={{ borderColor: `${cfg.cor}44`, backgroundColor: `${cfg.cor}12`, color: cfg.cor }}
                >
                  {cfg.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ─────────────────────────── Atividades Recentes ────────────────────────── */

const TIPO_ATIVIDADE: Record<string, { cor: string; icon: React.ComponentType<{ size?: number }> }> = {
  MOTORISTA:  { cor: "#38BDF8", icon: Car },
  CIDADE:     { cor: "#34D399", icon: MapPin },
  FRANQUIA:   { cor: "#3C82FF", icon: Building2 },
  CONTRATO:   { cor: "#A78BFA", icon: FileSignature },
  CAMPANHA:   { cor: "#FBBF24", icon: Megaphone },
  INTEGRACAO: { cor: "#A3A3A3", icon: ServerCog },
};
const ATIVIDADE_FALLBACK = { cor: "#A3A3A3", icon: Rocket };

function tempoRelativo(iso: string): string {
  const seg = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seg < 60) return "agora";
  const min = Math.floor(seg / 60);
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `há ${d} ${d === 1 ? "dia" : "dias"}`;
  const meses = Math.floor(d / 30);
  if (meses < 12) return `há ${meses} ${meses === 1 ? "mês" : "meses"}`;
  const anos = Math.floor(d / 365);
  return `há ${anos} ${anos === 1 ? "ano" : "anos"}`;
}

export const AtividadesRecentes: React.FC<{ atividades: AtividadeRecente[] }> = ({ atividades }) => {
  if (atividades.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><Rocket size={20} /></span>
        <p className="text-sm font-semibold text-neutral-300">Nenhuma atividade recente</p>
        <p className="text-xs text-neutral-500">Novos eventos da rede aparecem aqui em tempo real.</p>
      </div>
    );
  }

  return (
    <ol className="relative">
      {atividades.map((a, i) => {
        const cfg = TIPO_ATIVIDADE[a.tipo] ?? ATIVIDADE_FALLBACK;
        const ultimo = i === atividades.length - 1;
        return (
          <li key={a.id} className="relative flex gap-3.5 pb-4 last:pb-0">
            {!ultimo && <span className="absolute left-[15px] top-9 h-[calc(100%-1.75rem)] w-px bg-neutral-800" aria-hidden="true" />}
            <span
              className="relative z-10 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-800 bg-neutral-900"
              style={{ color: cfg.cor, boxShadow: `0 0 0 3px #0a0a0a` }}
            >
              <cfg.icon size={14} />
            </span>
            <div className="min-w-0 flex-1 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-neutral-800/30">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 truncate text-sm font-semibold text-white">{a.titulo}</p>
                <span className="shrink-0 text-[11px] text-neutral-500" title={fmtDateTime(a.dataHora)}>{tempoRelativo(a.dataHora)}</span>
              </div>
              <p className="mt-0.5 truncate text-xs text-neutral-400">{a.descricao}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
};
