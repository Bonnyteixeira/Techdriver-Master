import React, { useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Car, ImagePlus, FileCheck2, X, BellRing } from "lucide-react";
import { CategoriaModelo, StatusNotificacao } from "../../../services/central-notificacoes-mock.service";
import GlobalHelp from "../../../components/help/GlobalHelp";

export { exportarCsv, exportarExcel, exportarPdf } from "../../financeiro/components/shared";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/central-notificacoes", end: true },
  { label: "Nova Notificação", to: "/central-notificacoes/nova" },
  { label: "Agendamentos", to: "/central-notificacoes/agendamentos" },
  { label: "Histórico", to: "/central-notificacoes/historico" },
  { label: "Modelos", to: "/central-notificacoes/modelos" },
  { label: "Segmentações", to: "/central-notificacoes/segmentacoes" },
  { label: "Configurações", to: "/central-notificacoes/configuracoes" },
];

export const CentralNotifTopNav: React.FC = () => (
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

export const CentralNotifPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; helpKey?: string }> = ({ title, subtitle, back, actions, helpKey }) => {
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

/* ─── Status de notificação ──────────────────────────────────────────────── */

const STATUS_CFG: Record<StatusNotificacao, { label: string; cls: string }> = {
  AGENDADA: { label: "Agendada", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  EM_PROCESSAMENTO: { label: "Em Processamento", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  CONCLUIDA: { label: "Concluída", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  CANCELADA: { label: "Cancelada", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};

export const StatusNotificacaoBadge: React.FC<{ status: StatusNotificacao }> = ({ status }) => {
  const cfg = STATUS_CFG[status];
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
};

/* ─── Categoria de modelo ────────────────────────────────────────────────── */

const CATEGORIA_MODELO_CFG: Record<CategoriaModelo, string> = {
  "Promoção": "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  "Campanha": "text-purple-300 bg-purple-500/10 border-purple-800/40",
  "Comunicado": "text-sky-300 bg-sky-500/10 border-sky-800/40",
  "Aviso Operacional": "text-amber-300 bg-amber-500/10 border-amber-800/40",
  "Atualização do Sistema": "text-neutral-300 bg-neutral-800 border-neutral-700",
};

export const CategoriaModeloBadge: React.FC<{ categoria: CategoriaModelo }> = ({ categoria }) => (
  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CATEGORIA_MODELO_CFG[categoria]}`}>{categoria}</span>
);

/* ─── Upload de imagem (PNG/JPG/WEBP) ────────────────────────────────────── */

export const ImageUploadArea: React.FC<{
  value?: string | null;
  nomeArquivo?: string | null;
  onChange: (dataUrl: string, nomeArquivo: string) => void;
  onClear?: () => void;
}> = ({ value, nomeArquivo, onChange, onClear }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);

  const processar = (file: File | undefined) => {
    if (!file || !/^image\/(png|jpe?g|webp)$/.test(file.type)) return;
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result ?? ""), file.name);
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Imagem (opcional)</label>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => processar(e.target.files?.[0])} />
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
            <img src={value} alt={nomeArquivo ?? "Prévia"} className="h-20 w-20 rounded-lg object-cover" />
            <p className="flex max-w-full items-center gap-1 truncate text-xs text-neutral-300"><FileCheck2 size={13} className="shrink-0 text-emerald-400" /> {nomeArquivo}</p>
            {onClear && (
              <button type="button" onClick={(e) => { e.stopPropagation(); onClear(); }} className="mt-1 flex items-center gap-1 text-[11px] text-red-400 hover:text-red-300">
                <X size={11} /> Remover
              </button>
            )}
          </>
        ) : (
          <>
            <ImagePlus size={22} className="text-neutral-500" />
            <p className="text-xs text-neutral-400">Arraste uma imagem ou clique para selecionar</p>
            <p className="text-[11px] text-neutral-600">PNG, JPG ou WEBP</p>
          </>
        )}
      </div>
    </div>
  );
};

/* ─── Preview em tempo real (como aparece no app) ────────────────────────── */

export const NotificationPreviewCard: React.FC<{ titulo: string; mensagem: string; imagem?: string | null }> = ({ titulo, mensagem, imagem }) => (
  <div className="mx-auto w-full max-w-sm rounded-2xl border border-neutral-800 bg-neutral-950 p-3 shadow-xl">
    <div className="flex items-start gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0055FF]">
        <Car size={16} className="text-white" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-[11px] font-semibold text-neutral-400"><BellRing size={11} /> TechDriver</span>
          <span className="text-[11px] text-neutral-600">agora</span>
        </div>
        <p className="truncate text-sm font-bold text-white">{titulo || "Título da notificação"}</p>
        <p className="line-clamp-2 text-xs text-neutral-300">{mensagem || "A mensagem da notificação aparece aqui."}</p>
        {imagem && <img src={imagem} alt="Prévia" className="mt-2 h-32 w-full rounded-lg object-cover" />}
      </div>
    </div>
  </div>
);
