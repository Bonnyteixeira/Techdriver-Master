import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import GlobalHelp from "../../../components/help/GlobalHelp";
import { CardGlow } from "../../../components/ui/card-glow";
export { exportarCsv } from "../../../utils/csv-export.util";

const ACCENT_PADRAO = "#0055FF";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard Executivo", to: "/analytics", end: true },
  { label: "Operacional", to: "/analytics/operacional" },
  { label: "IA Operacional", to: "/analytics/ia" },
  { label: "Financeiro", to: "/analytics/financeiro" },
  { label: "Corridas", to: "/analytics/corridas" },
  { label: "Motoristas", to: "/analytics/motoristas" },
  { label: "Passageiros", to: "/analytics/passageiros" },
  { label: "Franquias", to: "/analytics/franquias" },
  { label: "Corporativo", to: "/analytics/corporativo" },
  { label: "Marketing & Promoções", to: "/analytics/marketing" },
  { label: "Marketplace", to: "/analytics/marketplace" },
  { label: "Serviços Personalizados", to: "/analytics/servicos-personalizados" },
  { label: "Segurança", to: "/analytics/seguranca" },
  { label: "Geográfico", to: "/analytics/geografico" },
  { label: "Comparativos", to: "/analytics/comparativos" },
  { label: "Construtor de Dashboards", to: "/analytics/construtor-dashboards" },
  { label: "Exportações", to: "/analytics/exportacoes" },
  { label: "Auditoria", to: "/analytics/auditoria" },
];

export const AnalyticsTopNav: React.FC = () => (
  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 print:hidden">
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

export const AnalyticsPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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
      {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Liga o efeito em cores (CardGlow). Hex ou `true` = azul do módulo. */
  accent?: string | boolean;
}> = ({ title, description, actions, children, className, accent = false }) => {
  const cor = typeof accent === "string" ? accent : accent ? ACCENT_PADRAO : null;
  return (
    <section
      className={`relative overflow-hidden rounded-xl border p-4 ${cor ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900"} ${className ?? ""}`}
      style={cor ? { boxShadow: `0 16px 40px -26px ${cor}55` } : undefined}
    >
      {cor && <CardGlow accent={cor} />}
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="relative mt-3.5">{children}</div>
    </section>
  );
};

/* ─── Tile compacto de estatística ─────────────────────────────────────── */

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string; helpKey?: string; sub?: string }> = ({ icon, label, value, accent = ACCENT_PADRAO, helpKey, sub }) => (
  <div className="group relative min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700">
    <span
      className="pointer-events-none absolute -right-5 -top-6 h-16 w-16 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
      style={{ background: accent }}
    />
    <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
    <div className="relative flex min-w-0 items-start gap-2 text-neutral-500">
      <span
        className="shrink-0 transition-transform duration-200 group-hover:scale-110"
        style={{ color: accent, filter: `drop-shadow(0 0 8px ${accent}55)` }}
      >
        {icon}
      </span>
      <p className="flex min-w-0 items-center gap-1 break-words text-[11px] uppercase leading-tight tracking-[0.1em]">
        {label}
        {helpKey && <GlobalHelp helpKey={helpKey} />}
      </p>
    </div>
    <p className="relative mt-1 min-w-0 break-words text-base font-bold leading-snug text-white">{value}</p>
    {sub && <p className="relative mt-0.5 text-[11px] text-neutral-500">{sub}</p>}
  </div>
);

/* ─── Aviso de recurso exclusivo da Matriz ───────────────────────────────── */

export const SomenteMatrizAviso: React.FC<{ recurso: string }> = ({ recurso }) => (
  <div className="rounded-xl border border-amber-800/40 bg-amber-500/10 p-6 text-center">
    <p className="text-sm font-semibold text-amber-300">{recurso} é um recurso exclusivo da Matriz.</p>
    <p className="mt-1 text-xs text-amber-200/70">Franquias visualizam apenas os indicadores da própria operação.</p>
  </div>
);

/* ─── Exportações (CSV / Excel / PDF) — mesmo padrão do módulo Financeiro ── */

function baixarBlob(blob: Blob, nomeArquivo: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  link.click();
  URL.revokeObjectURL(url);
}

// exportarCsv agora vem de utils/csv-export.util.ts (Gate Enterprise Gold
// Definitivo — correção da causa raiz, era duplicada em 15 módulos).

// Gate 10 (G10-06) — escapa HTML na exportação "Excel" (que é uma tabela HTML):
// sem isso, uma célula com `<script>`/`</td>` corrompe o arquivo e vira XSS se
// aberto no navegador.
function escaparHtml(cell: string | number): string {
  return String(cell ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string
  ));
}

/** Exporta uma tabela HTML reconhecida nativamente pelo Excel (sem depender de bibliotecas com CVEs abertas, como o pacote npm "xlsx"). */
export function exportarExcel(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const th = header.map((h) => `<th>${escaparHtml(h)}</th>`).join("");
  const tr = rows.map((row) => `<tr>${row.map((cell) => `<td>${escaparHtml(cell)}</td>`).join("")}</tr>`).join("");
  const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></body></html>`;
  baixarBlob(new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" }), `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.xls`);
}

export async function exportarPdf(nomeArquivo: string, titulo: string, header: string[], rows: (string | number)[][]): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: rows.length && header.length > 6 ? "landscape" : "portrait" });
  doc.setFontSize(14);
  doc.text(titulo, 14, 16);
  doc.setFontSize(9);
  doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, 14, 22);
  autoTable(doc, { head: [header], body: rows.map((r) => r.map(String)), startY: 27, styles: { fontSize: 8 }, headStyles: { fillColor: [0, 85, 255] } });
  doc.save(`${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
