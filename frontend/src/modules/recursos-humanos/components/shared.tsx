import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { StatusFuncionario, StatusAcesso, TipoVinculo } from "../../../services/recursos-humanos-mock.service";
import GlobalHelp from "../../../components/help/GlobalHelp";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/recursos-humanos", end: true },
  { label: "Departamentos", to: "/recursos-humanos/departamentos" },
  { label: "Funções e Cargos", to: "/recursos-humanos/funcoes-cargos" },
  { label: "Funcionários", to: "/recursos-humanos/funcionarios" },
  { label: "Organograma", to: "/recursos-humanos/organograma" },
  { label: "Permissões", to: "/recursos-humanos/permissoes" },
  { label: "Controle de Acessos", to: "/recursos-humanos/controle-acessos" },
  { label: "Auditoria", to: "/recursos-humanos/auditoria" },
  { label: "Configurações", to: "/recursos-humanos/configuracoes" },
];

export const RHTopNav: React.FC = () => (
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

export const RHPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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

export const SectionCard: React.FC<{ title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string; helpKey?: string }> = ({ title, description, actions, children, className, helpKey }) => (
  <section className={`rounded-xl border border-neutral-800 bg-neutral-900 p-4 ${className ?? ""}`}>
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-1.5 text-lg font-semibold text-white">
          {title}
          {helpKey && <GlobalHelp helpKey={helpKey} />}
        </h2>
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

/* ─── Badges de status ──────────────────────────────────────────────────── */

const STATUS_FUNCIONARIO_CFG: Record<StatusFuncionario, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  AFASTADO: { label: "Afastado", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
};
export const StatusFuncionarioBadge: React.FC<{ status: StatusFuncionario }> = ({ status }) => {
  const cfg = STATUS_FUNCIONARIO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_ACESSO_CFG: Record<StatusAcesso, { label: string; cls: string }> = {
  CONVITE_ENVIADO: { label: "Convite Enviado", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  AGUARDANDO_PRIMEIRO_ACESSO: { label: "Aguardando 1º Acesso", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  BLOQUEADO: { label: "Bloqueado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  INATIVO: { label: "Sem Acesso", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusAcessoBadge: React.FC<{ status: StatusAcesso }> = ({ status }) => {
  const cfg = STATUS_ACESSO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const TIPO_VINCULO_LABEL: Record<TipoVinculo, string> = {
  CLT: "CLT",
  PJ: "PJ",
  TERCEIRIZADO: "Terceirizado",
  ESTAGIO: "Estágio",
  TEMPORARIO: "Temporário",
};
export const TipoVinculoBadge: React.FC<{ tipo: TipoVinculo }> = ({ tipo }) => (
  <span className="inline-flex rounded-full border border-neutral-700 bg-neutral-800 px-2.5 py-0.5 text-xs font-semibold text-neutral-300">{TIPO_VINCULO_LABEL[tipo]}</span>
);

/* ─── Exportação / Importação CSV ───────────────────────────────────────── */

// GATE HR — mesma defesa do Gate 10 (Analytics, G10-05): uma célula que começa
// com = + - @ (ou TAB/CR) é interpretada como fórmula por Excel/Sheets/LibreOffice.
// Nome/cargo/e-mail de funcionário vêm de dado que qualquer TENANT_ADMIN/MANAGER
// pode digitar no cadastro — sem isso, um funcionário com nome `=HYPERLINK(...)`
// vira execução de fórmula na máquina de quem abre o CSV exportado.
function sanitizarCelulaCsv(cell: string | number): string {
  const s = String(cell ?? "");
  const perigosa = /^[=+\-@\t\r]/.test(s);
  return (perigosa ? `'${s}` : s).replace(/"/g, '""');
}

export function exportarCsv(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const csv = [header, ...rows].map((row) => row.map((cell) => `"${sanitizarCelulaCsv(cell)}"`).join(";")).join("\n");
  const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function parseCsvLinha(linha: string): string[] {
  const campos: string[] = [];
  let atual = "";
  let dentroAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (dentroAspas && linha[i + 1] === '"') { atual += '"'; i++; }
      else dentroAspas = !dentroAspas;
    } else if (c === ";" && !dentroAspas) {
      campos.push(atual); atual = "";
    } else {
      atual += c;
    }
  }
  campos.push(atual);
  return campos;
}

export function importarCsv(texto: string): string[][] {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim().length > 0);
  return linhas.slice(1).map(parseCsvLinha);
}

export function lerArquivoTexto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, "utf-8");
  });
}
