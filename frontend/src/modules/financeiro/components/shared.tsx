import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import GlobalHelp from "../../../components/help/GlobalHelp";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/financeiro", end: true },
  { label: "Receitas", to: "/financeiro/receitas" },
  { label: "Assinaturas", to: "/financeiro/assinaturas" },
  { label: "Diárias", to: "/financeiro/diarias" },
  { label: "Comissões", to: "/financeiro/comissoes" },
  { label: "Royalties", to: "/financeiro/royalties" },
  { label: "Repasses", to: "/financeiro/repasses" },
  { label: "Extrato Financeiro", to: "/financeiro/extrato" },
  { label: "Fluxo de Caixa", to: "/financeiro/fluxo-caixa" },
  { label: "Relatórios", to: "/financeiro/relatorios" },
  { label: "Configurações", to: "/financeiro/configuracoes" },
];

export const FinanceiroTopNav: React.FC = () => (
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

export const FinanceiroPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; helpKey?: string }> = ({ title, subtitle, back, actions, helpKey }) => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl space-y-1">
        {back && (
          <button onClick={() => navigate(-1)} className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-300">
            <ArrowLeft size={14} /> Voltar
          </button>
        )}
        <h1 className="flex items-center gap-1.5 text-2xl font-bold text-white">
          {title}
          {helpKey && <GlobalHelp helpKey={helpKey} />}
        </h1>
        {subtitle && <p className="text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
    </div>
  );
};

/* ─── Card de seção ─────────────────────────────────────────────────────── */

export const SectionCard: React.FC<{ title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; helpKey?: string }> = ({ title, description, actions, children, helpKey }) => (
  <section className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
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

export const StatTile: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string; helpKey?: string }> = ({ icon, label, value, accent = "text-[#0055FF]", helpKey }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-md">
    <div className="flex items-center gap-2 text-neutral-500">
      <span className={accent}>{icon}</span>
      <p className="flex items-center gap-1 text-[11px] uppercase leading-tight tracking-[0.1em]">
        {label}
        {helpKey && <GlobalHelp helpKey={helpKey} />}
      </p>
    </div>
    <p className="mt-1 break-words text-base font-bold leading-snug text-white">{value}</p>
  </div>
);

/* ─── Badges de status ──────────────────────────────────────────────────── */

function Badge({ label, cls }: { label: string; cls: string }) {
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

const PAGAMENTO_CFG: Record<string, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  PROCESSANDO: { label: "Processando", cls: "text-blue-300 bg-blue-500/10 border-blue-800/40" },
  APROVADO: { label: "Aprovado", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  RECUSADO: { label: "Recusado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  ESTORNADO: { label: "Estornado", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  CANCELADO: { label: "Cancelado", cls: "text-neutral-500 bg-neutral-800 border-neutral-700" },
};
export const PagamentoStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = PAGAMENTO_CFG[status] ?? PAGAMENTO_CFG.PENDENTE;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

const ASSINATURA_CFG: Record<string, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-neutral-500 bg-neutral-800 border-neutral-700" },
  EXPIRADO: { label: "Vencido", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  CANCELADO: { label: "Cancelado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const AssinaturaStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = ASSINATURA_CFG[status] ?? ASSINATURA_CFG.INATIVO;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

const DIARIA_CFG: Record<string, { label: string; cls: string }> = {
  PAGA: { label: "Paga", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  PENDENTE: { label: "Pendente", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
};
export const DiariaStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = DIARIA_CFG[status] ?? DIARIA_CFG.PENDENTE;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

const REPASSE_CFG: Record<string, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  PROCESSANDO: { label: "Processando", cls: "text-blue-300 bg-blue-500/10 border-blue-800/40" },
  PAGO: { label: "Pago", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
};
export const RepasseStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = REPASSE_CFG[status] ?? REPASSE_CFG.PENDENTE;
  return <Badge label={cfg.label} cls={cfg.cls} />;
};

export const BILLING_TYPE_LABEL: Record<string, string> = {
  COMMISSION: "Percentual (Comissão)",
  DAILY_FEE: "Diária",
  MONTHLY_SUBSCRIPTION: "Assinatura",
  HYBRID: "Híbrido",
  DEFAULT: "Padrão (20%)",
};

/* ─── Exportações (CSV / Excel / PDF) ───────────────────────────────────── */

function baixarBlob(blob: Blob, nomeArquivo: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportarCsv(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
  baixarBlob(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" }), `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.csv`);
}

/** Exporta uma tabela HTML reconhecida nativamente pelo Excel (sem depender de bibliotecas com CVEs abertas, como o pacote npm "xlsx"). */
export function exportarExcel(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const th = header.map((h) => `<th>${h}</th>`).join("");
  const tr = rows.map((row) => `<tr>${row.map((cell) => `<td>${String(cell)}</td>`).join("")}</tr>`).join("");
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
