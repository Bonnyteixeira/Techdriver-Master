import React, { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, UploadCloud, FileCheck2, X } from "lucide-react";
import { StatusVencimento, StatusAssinatura, configuracoesJuridicoService } from "../../../services/juridico-mock.service";
import GlobalHelp from "../../../components/help/GlobalHelp";
export { exportarCsv } from "../../../utils/csv-export.util";

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// calcularStatusVencimento() sempre usou 90 dias fixo; a tela Configurações
// salvava os toggles de alerta mas nada nunca lia de volta. Este hook busca
// a configuração real do tenant uma vez por página e devolve a janela
// (a mais ampla habilitada) pra passar em calcularStatusVencimento(data, janela).
// 90 como fallback enquanto carrega — mesmo default de sempre, sem regressão
// visual até a config real chegar.
export function useJanelaVencimentoDias(tenantId: string | undefined): number {
  const [janela, setJanela] = useState(90);
  useEffect(() => {
    if (!tenantId) return;
    let cancelado = false;
    configuracoesJuridicoService.get(tenantId).then((cfg) => {
      if (!cancelado) setJanela(configuracoesJuridicoService.janelaVencimentoDias(cfg));
    }).catch(() => {});
    return () => { cancelado = true; };
  }, [tenantId]);
  return janela;
}

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/juridico-contratos", end: true },
  { label: "Contratos", to: "/juridico-contratos/contratos" },
  { label: "Licenças e Autorizações", to: "/juridico-contratos/licencas-autorizacoes" },
  { label: "Assinaturas", to: "/juridico-contratos/assinaturas" },
  { label: "Documentos Jurídicos", to: "/juridico-contratos/documentos-juridicos" },
  { label: "Procurações", to: "/juridico-contratos/procuracoes" },
  { label: "Termos e Políticas", to: "/juridico-contratos/termos-politicas" },
  { label: "Compliance da Rede", to: "/juridico-contratos/compliance-rede" },
  { label: "Pendências Jurídicas", to: "/juridico-contratos/pendencias" },
  { label: "Auditoria", to: "/juridico-contratos/auditoria" },
  { label: "Configurações", to: "/juridico-contratos/configuracoes" },
];

export const JuridicoTopNav: React.FC = () => (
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

export const JuridicoPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode }> = ({ title, subtitle, back, actions }) => {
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

const STATUS_VENCIMENTO_CFG: Record<StatusVencimento, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  VENCENDO: { label: "Vencendo", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  VENCIDO: { label: "Vencido", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const StatusVencimentoBadge: React.FC<{ status: StatusVencimento }> = ({ status }) => {
  const cfg = STATUS_VENCIMENTO_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

const STATUS_ASSINATURA_CFG: Record<StatusAssinatura, { label: string; cls: string }> = {
  AGUARDANDO: { label: "Aguardando Assinatura", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  ASSINADO: { label: "Assinado", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  RECUSADO: { label: "Recusado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  CANCELADO: { label: "Cancelado", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};
export const StatusAssinaturaBadge: React.FC<{ status: StatusAssinatura }> = ({ status }) => {
  const cfg = STATUS_ASSINATURA_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

export type SituacaoCompliance = "Regular" | "Atenção" | "Irregular";
const SITUACAO_COMPLIANCE_CFG: Record<SituacaoCompliance, { cls: string }> = {
  "Regular": { cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  "Atenção": { cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  "Irregular": { cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};
export const SituacaoComplianceBadge: React.FC<{ situacao: SituacaoCompliance }> = ({ situacao }) => (
  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${SITUACAO_COMPLIANCE_CFG[situacao].cls}`}>{situacao}</span>
);

/** Deriva a situação de compliance a partir dos status de vencimento de todos os
 *  documentos vinculados a uma franquia — vencido pesa mais que vencendo. */
export function situacaoDeStatus(statusList: StatusVencimento[]): SituacaoCompliance {
  if (statusList.length === 0) return "Irregular";
  if (statusList.includes("VENCIDO")) return "Irregular";
  if (statusList.includes("VENCENDO")) return "Atenção";
  return "Regular";
}

/* ─── Upload drag-and-drop ───────────────────────────────────────────────── */

export const UploadArea: React.FC<{
  label: string;
  accept?: string;
  value?: string | null;
  nomeArquivo?: string | null;
  onChange: (dataUrl: string, nomeArquivo: string) => void;
  onClear?: () => void;
}> = ({ label, accept = ".pdf,.doc,.docx,.xls,.xlsx,.zip,.png,.jpg,.jpeg", value, nomeArquivo, onChange, onClear }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);

  const processar = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result ?? ""), file.name);
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-1.5">
      <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{label}</label>
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); processar(e.dataTransfer.files?.[0]); }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-5 text-center transition ${
          arrastando ? "border-[#0055FF] bg-[#0055FF]/10" : "border-neutral-700 bg-neutral-800 hover:border-neutral-600"
        }`}
      >
        {value ? (
          <>
            <FileCheck2 size={20} className="text-emerald-400" />
            <p className="max-w-full truncate text-xs text-neutral-300">{nomeArquivo}</p>
            {onClear && (
              <button type="button" onClick={(e) => { e.stopPropagation(); onClear(); }} className="mt-1 flex items-center gap-1 text-[11px] text-red-400 hover:text-red-300">
                <X size={11} /> Remover
              </button>
            )}
          </>
        ) : (
          <>
            <UploadCloud size={20} className="text-neutral-500" />
            <p className="text-xs text-neutral-400">Arraste um arquivo aqui ou clique para selecionar</p>
          </>
        )}
        <input ref={inputRef} type="file" accept={accept} className="hidden" onChange={(e) => processar(e.target.files?.[0])} />
      </div>
    </div>
  );
};

/* ─── Exportação CSV ────────────────────────────────────────────────────── */
// Achado real (Gate Enterprise Gold Definitivo): esta cópia local nunca
// neutralizava CSV/Formula Injection (só escapava aspas). Substituída pela
// função raiz única (utils/csv-export.util.ts).
