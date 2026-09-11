import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/central-comunicacao", end: true },
  { label: "Conversas", to: "/central-comunicacao/conversas" },
  { label: "Grupos", to: "/central-comunicacao/grupos" },
  { label: "Comunicados", to: "/central-comunicacao/comunicados" },
  { label: "Arquivos Compartilhados", to: "/central-comunicacao/arquivos" },
  { label: "Histórico", to: "/central-comunicacao/historico" },
  { label: "Configurações", to: "/central-comunicacao/configuracoes" },
];

export const CentralComunicacaoTopNav: React.FC = () => (
  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
    {TABS.map((tab) => (
      <NavLink
        key={tab.to}
        to={tab.to}
        end={tab.end}
        className={({ isActive }) =>
          `shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
            isActive
              ? "bg-[#0055FF] text-white border-[#0047DD] shadow-[0_0_10px_#3C82FFAA]"
              : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
          }`
        }
      >
        {tab.label}
      </NavLink>
    ))}
  </div>
);

/* ─── Cabeçalho padrão das subpáginas ───────────────────────────────────── */

export const CentralComunicacaoPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl space-y-1">
        {back && (
          <button onClick={() => navigate(-1)} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
            <ArrowLeft size={14} /> Voltar
          </button>
        )}
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{ title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, description, actions, children, className }) => (
  <section className={`rounded-xl border border-neutral-800 bg-neutral-900 p-4 ${className ?? ""}`}>
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
      </div>
      {actions}
    </div>
    <div className="mt-3.5">{children}</div>
  </section>
);

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string }> = ({ icon, label, value, accent = "text-[#0055FF]" }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-md">
    <div className="flex items-center gap-2 text-neutral-500">
      <span className={accent}>{icon}</span>
      <p className="text-[11px] uppercase leading-tight tracking-[0.1em]">{label}</p>
    </div>
    <p className="mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
  </div>
);

/* ─── Presença ──────────────────────────────────────────────────────────── */
// Só sabemos de verdade se alguém está Online/Offline (conexão do socket).
// Ausente/Ocupado são uma preferência local do próprio usuário, não algo que
// os outros participantes possam ver em tempo real ainda.

export type StatusPresenca = "ONLINE" | "AUSENTE" | "OCUPADO" | "OFFLINE";

const PRESENCA_COR: Record<StatusPresenca, string> = {
  ONLINE: "bg-emerald-400",
  AUSENTE: "bg-amber-400",
  OCUPADO: "bg-red-400",
  OFFLINE: "bg-neutral-600",
};

export const PresenceDot: React.FC<{ status: StatusPresenca; className?: string }> = ({ status, className }) => (
  <span className={`inline-block h-2.5 w-2.5 rounded-full border-2 border-neutral-950 ${PRESENCA_COR[status]} ${className ?? ""}`} />
);

export const PRESENCA_LABEL: Record<StatusPresenca, string> = {
  ONLINE: "Online",
  AUSENTE: "Ausente",
  OCUPADO: "Ocupado",
  OFFLINE: "Offline",
};

/* ─── Cargo (role) ──────────────────────────────────────────────────────── */

export const ROLE_LABEL: Record<string, string> = {
  MASTER_ADMIN: "Administrador Master",
  SUPER_ADMIN: "Super Administrador",
  FINANCIAL_ADMIN: "Administrador Financeiro",
  SUPPORT_ADMIN: "Administrador de Suporte",
  AUDITOR_ADMIN: "Auditor",
  TENANT_ADMIN: "Administrador da Franquia",
  MANAGER: "Gerente",
  FRANCHISEE: "Franqueado",
  DRIVER: "Motorista",
  PASSENGER: "Passageiro",
};

export function labelCargo(role?: string): string {
  return (role && ROLE_LABEL[role]) || role || "—";
}

/* ─── Exportação CSV ────────────────────────────────────────────────────── */
// Auditoria Central de Comunicação (2026-09) — achado CRÍTICO (mesma classe
// já corrigida na Central de Atendimento): nomes de conversa/autor/ação vêm
// de dado controlado por usuário (nome de grupo, nome de contato) e iam pro
// CSV sem neutralizar =+-@ — um valor começando com um desses abre como
// fórmula ativa (vetor DDE clássico) quando outro admin abre o export no
// Excel. O escape de aspas do CSV não neutraliza isso — é uma camada
// diferente. Prefixo de aspa simples (padrão OWASP) só quando necessário.
const GATILHO_FORMULA = new Set(["=", "+", "-", "@", "\t", "\r"]);
function celulaSegura(valor: string | number): string {
  const bruto = String(valor);
  const segura = GATILHO_FORMULA.has(bruto[0]) ? `'${bruto}` : bruto;
  return segura.replace(/"/g, '""');
}

export function exportarCsv(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const csv = [header, ...rows].map((row) => row.map((cell) => `"${celulaSegura(cell)}"`).join(";")).join("\n");
  const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
