import React, { useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { usePlataformaAcesso } from "../../../hooks/useVisibilidadeModulos";
import { ArrowLeft, FileCheck2, ImagePlus, Lock, ShieldAlert, X } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { login } from "../../../services/auth.service";
import GlobalHelp from "../../../components/help/GlobalHelp";

export { exportarCsv, exportarExcel, exportarPdf } from "../../financeiro/components/shared";

/* ─── Navegação entre as telas do módulo ───────────────────────────────── */

const TABS = [
  { label: "Dashboard", to: "/plataforma-integracoes", end: true },
  { label: "Aplicativo Mobile", to: "/plataforma-integracoes/aplicativo-mobile" },
  { label: "Idiomas", to: "/plataforma-integracoes/idiomas" },
  { label: "Google Maps", to: "/plataforma-integracoes/google-maps" },
  { label: "Clima", to: "/plataforma-integracoes/clima" },
  { label: "E-mail Corporativo", to: "/plataforma-integracoes/email-corporativo" },
  { label: "WhatsApp", to: "/plataforma-integracoes/whatsapp" },
  { label: "Gateways de Pagamento", to: "/plataforma-integracoes/gateways" },
  { label: "Push / FCM", to: "/plataforma-integracoes/push-fcm" },
  { label: "Roteamento Financeiro", to: "/plataforma-integracoes/roteamento-financeiro" },
  { label: "Inteligência Artificial", to: "/plataforma-integracoes/ia" },
  { label: "White Label", to: "/plataforma-integracoes/white-label" },
  { label: "Monitoramento", to: "/plataforma-integracoes/monitoramento" },
  { label: "Configurações", to: "/plataforma-integracoes/configuracoes" },
  { label: "Auditoria", to: "/plataforma-integracoes/auditoria" },
  { label: "Central de Ajuda Global", to: "/plataforma-integracoes/central-ajuda-global" },
  { label: "Institucional (Sobre o App)", to: "/plataforma-integracoes/institucional" },
];

// Matriz vê todas as abas; franquia só as do escopo dela liberadas no wizard.
export const PlataformaTopNav: React.FC = () => {
  const acesso = usePlataformaAcesso();
  const tabs = acesso.todas ? TABS : TABS.filter((t) => acesso.abasLiberadas.includes(t.to));
  return (
  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
    {tabs.map((tab) => (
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
};

/* ─── Cabeçalho padrão das subpáginas ───────────────────────────────────── */

export const PlataformaPageHeader: React.FC<{ title: string; subtitle?: React.ReactNode; back?: boolean; actions?: React.ReactNode; helpKey?: string }> = ({ title, subtitle, back, actions, helpKey }) => {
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

/* ─── Status Geral (🟢 Operacional / 🟡 Atenção / 🔴 Falha) ─────────────── */

export type StatusGeral = "OPERACIONAL" | "ATENCAO" | "FALHA";

const STATUS_GERAL_CFG: Record<StatusGeral, { label: string; dot: string; cls: string }> = {
  OPERACIONAL: { label: "Operacional", dot: "🟢", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  ATENCAO: { label: "Atenção", dot: "🟡", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  FALHA: { label: "Falha", dot: "🔴", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

export const StatusBadge: React.FC<{ status: StatusGeral }> = ({ status }) => {
  const cfg = STATUS_GERAL_CFG[status];
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.dot} {cfg.label}</span>;
};

/* ─── Upload de imagem (PNG/JPG/WEBP) com preview ───────────────────────── */

export const ImageUploadArea: React.FC<{
  label: string;
  value?: string | null;
  onChange: (dataUrl: string) => void;
  onClear?: () => void;
  aspecto?: string;
}> = ({ label, value, onChange, onClear, aspecto = "aspect-video" }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);

  const processar = (file: File | undefined) => {
    if (!file || !/^image\/(png|jpe?g|webp|x-icon|vnd\.microsoft\.icon)$/.test(file.type)) return;
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result ?? ""));
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">{label}</label>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/x-icon" className="hidden" onChange={(e) => processar(e.target.files?.[0])} />
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); processar(e.dataTransfer.files?.[0]); }}
        onClick={() => inputRef.current?.click()}
        className={`flex ${aspecto} cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed p-3 text-center transition ${
          arrastando ? "border-[#0055FF] bg-[#0055FF]/10" : "border-neutral-700 bg-neutral-800 hover:border-neutral-600"
        }`}
      >
        {value ? (
          <>
            <img src={value} alt={label} className="max-h-full max-w-full rounded-lg object-contain" />
            {onClear && (
              <button type="button" onClick={(e) => { e.stopPropagation(); onClear(); }} className="mt-1 flex items-center gap-1 text-[11px] text-red-400 hover:text-red-300">
                <X size={11} /> Remover
              </button>
            )}
          </>
        ) : (
          <>
            <ImagePlus size={20} className="text-neutral-500" />
            <p className="text-[11px] text-neutral-500">Arraste ou clique para enviar</p>
          </>
        )}
      </div>
    </div>
  );
};

export const PreviewBadge: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="inline-flex items-center gap-1 rounded-full border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
    <FileCheck2 size={10} /> {children}
  </span>
);

/* ─── Confirmação de senha para alterações críticas ─────────────────────── */

export const ConfirmarSenhaModal: React.FC<{
  modulo: string;
  acao: string;
  onCancel: () => void;
  onConfirmed: () => void;
}> = ({ modulo, acao, onCancel, onConfirmed }) => {
  const { user } = useAuth();
  const [senha, setSenha] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [erro, setErro] = useState("");

  const confirmar = async () => {
    if (!user?.email || !senha) return;
    setVerificando(true);
    setErro("");
    try {
      const resposta = await login(user.email, senha);
      // O LocalAuthGuard já valida a senha antes do controller responder — se a senha
      // estivesse errada, a chamada teria caído no catch (401) abaixo. Chegar aqui com
      // `mfaRequired: true` (em vez de access_token) só significa que a conta tem MFA
      // ativo, não que a senha esteja incorreta; não é preciso repetir o código TOTP
      // para confirmar uma ação crítica já autenticada — só a senha mesmo.
      if (!resposta.access_token && !resposta.mfaRequired) {
        setErro("Não foi possível confirmar a senha. Tente novamente.");
        return;
      }
      // Não registra auditoria manualmente aqui: a própria action chamada em
      // onConfirmed() salva via settingsService.update() -> PUT /settings, que já
      // grava SETTINGS_ATUALIZACAO no audit log real (SettingsService.upsertMany).
      onConfirmed();
    } catch {
      setErro("Senha incorreta. Tente novamente.");
    } finally {
      setVerificando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onCancel}>
      <div className="w-full max-w-sm space-y-4 rounded-xl border border-neutral-800 bg-neutral-900 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
            <ShieldAlert size={18} />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Confirmação de Segurança</p>
            <p className="text-xs text-neutral-500">Alteração crítica em {modulo} — confirme sua senha para continuar.</p>
          </div>
        </div>
        <p className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-xs text-neutral-400">{acao}</p>
        <div className="relative">
          <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void confirmar(); }}
            placeholder="Sua senha atual"
            autoFocus
            className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-[#0055FF]"
          />
        </div>
        {erro && <p className="text-xs text-red-400">{erro}</p>}
        <div className="flex gap-2">
          <button onClick={() => void confirmar()} disabled={verificando || !senha} className="flex-1 rounded-lg bg-[#0055FF] py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">
            {verificando ? "Verificando..." : "Confirmar"}
          </button>
          <button onClick={onCancel} className="flex-1 rounded-lg border border-neutral-700 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
        </div>
      </div>
    </div>
  );
};
