import { useState, useEffect, FormEvent, ReactNode } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Eye, EyeOff, LogIn, AlertCircle, ShieldCheck, ArrowLeft, Car, Copy, Loader2, KeyRound } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { mfaSetupStart, MfaSetupResponse } from "../../services/auth.service";
// WebP (~150 KB) em vez do PNG original (~2 MB): a imagem institucional era o
// maior peso da tela de login e atrasava a primeira pintura.
import loginDark from "../../../assets/login-dark.webp";
import loginLight from "../../../assets/login-light.webp";

const REMEMBER_EMAIL_KEY = "techdriver-remember-email";
// Site institucional (porta de entrada do sistema) — botão "Voltar ao Site".
const SITE_URL: string = import.meta.env.VITE_SITE_URL || "http://localhost:5174";

const Field = ({
  label, type = "text", value, onChange, placeholder, autoComplete, required = true, inputMode, children,
}: {
  label: string; type?: string; value: string; onChange: (v: string) => void;
  placeholder?: string; autoComplete?: string; required?: boolean;
  inputMode?: "text" | "numeric"; children?: ReactNode;
}) => (
  <div>
    <label className="mb-1.5 block text-xs font-medium text-neutral-500 dark:text-neutral-400">{label}</label>
    <div className="relative">
      <input
        type={type} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder} autoComplete={autoComplete} required={required} inputMode={inputMode}
        className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#0055FF] focus:ring-2 focus:ring-[#0055FF]/20 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder-neutral-600"
      />
      {children}
    </div>
  </div>
);

const EyeBtn = ({ show, toggle }: { show: boolean; toggle: () => void }) => (
  <button type="button" tabIndex={-1} onClick={toggle}
    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 transition hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300">
    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
  </button>
);

const ErrorBanner = ({ message }: { message: string }) => (
  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-600 dark:border-red-800/50 dark:bg-red-950/40 dark:text-red-400">
    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
    <span>{message}</span>
  </div>
);

function resolveErrorMessage(err: any): string {
  const status = err?.response?.status;
  const msg = err?.response?.data?.message || err?.message || String(err);
  if (status === 429) return "Muitas tentativas. Aguarde 1 minuto e tente novamente.";
  if (status === 401 || status === 403) return "E-mail ou senha inválidos. Verifique suas credenciais.";
  if (!status) return `Erro de conexão: não foi possível alcançar o servidor (${msg}). Verifique se o backend está rodando.`;
  return `Erro ${status}: ${msg}`;
}

export default function LoginPage() {
  const { login, confirmMfa, confirmMfaSetup, confirmPasswordChange, logout, isAuthenticated, isLoading, user } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const fromState = (location.state as { from?: string })?.from;
  // GATE 7.2 — o escritório de contabilidade (CONTADOR) tem experiência própria.
  const destino = () =>
    String(user?.role ?? "") === "CONTADOR"
      ? "/portal-contabil"
      : fromState || "/dashboard-corporativo";
  const from = destino();

  // Etapa 3 — setup obrigatório de MFA (RN-SEC-005): dispara quando o backend
  // sinaliza que o perfil exige MFA e ainda não foi configurado. Nenhuma
  // sessão existe até o código ser confirmado — não dá pra pular esta etapa.
  const [showMfaSetup, setShowMfaSetup] = useState(false);
  const [mfaSetupTempToken, setMfaSetupTempToken] = useState<string | null>(null);
  const [mfaSetupData, setMfaSetupData] = useState<MfaSetupResponse | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [mfaSetupCode, setMfaSetupCode] = useState("");

  // GATE HR — troca de senha obrigatória no primeiro acesso (Configurações >
  // Segurança > "Forçar Troca de Senha"). Mesma lógica de showMfaSetup: sem
  // sessão até a nova senha ser confirmada.
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [passwordChangeTempToken, setPasswordChangeTempToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Entrada pelo site institucional ("Área do Cliente" → /login?entrada=site) ou
  // pelo link enviado ao franqueado no cadastro (/login?entrada=franquia):
  // sempre exige autenticação — encerra a sessão anterior em vez de redirecionar
  // direto para o painel (o link aberto no navegador da Matriz caía no Master).
  const [encerrandoSessao, setEncerrandoSessao] = useState(
    () => ["site", "franquia"].includes(new URLSearchParams(location.search).get("entrada") ?? ""),
  );

  useEffect(() => {
    if (!encerrandoSessao || isLoading) return;
    (async () => {
      if (isAuthenticated) {
        try { await logout(); } catch { /* sessão já inválida no backend */ }
      }
      navigate("/login", { replace: true });
      setEncerrandoSessao(false);
    })();
  }, [encerrandoSessao, isLoading, isAuthenticated, logout, navigate]);

  useEffect(() => {
    if (encerrandoSessao) return;
    if (!isLoading && isAuthenticated && !showMfaSetup && !showPasswordChange) navigate(from, { replace: true });
  }, [encerrandoSessao, isAuthenticated, isLoading, navigate, from, showMfaSetup, showPasswordChange]);

  const [email, setEmail] = useState(() => localStorage.getItem(REMEMBER_EMAIL_KEY) || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => !!localStorage.getItem(REMEMBER_EMAIL_KEY));
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Etapa 2 — Google Authenticator (MFA), exigida quando o backend retorna mfaRequired
  const [mfaTempToken, setMfaTempToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  async function iniciarConfiguracaoMfa(tempToken: string) {
    setMfaSetupTempToken(tempToken);
    setShowMfaSetup(true);
    setLoadingQr(true);
    try {
      const data = await mfaSetupStart(tempToken);
      setMfaSetupData(data);
    } catch (err: any) {
      setError(resolveErrorMessage(err));
    } finally {
      setLoadingQr(false);
    }
  }

  async function handleSubmitCredentials(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (rememberMe) localStorage.setItem(REMEMBER_EMAIL_KEY, email);
      else localStorage.removeItem(REMEMBER_EMAIL_KEY);

      const result = await login(email, password);
      if (result.mfaRequired && result.tempToken) {
        setMfaTempToken(result.tempToken);
      } else if (result.mfaSetupRequired && result.tempToken) {
        await iniciarConfiguracaoMfa(result.tempToken);
      } else if (result.passwordChangeRequired && result.tempToken) {
        setPasswordChangeTempToken(result.tempToken);
        setShowPasswordChange(true);
      } else {
        navigate(from, { replace: true });
      }
    } catch (err: any) {
      setError(resolveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitMfa(e: FormEvent) {
    e.preventDefault();
    if (!mfaTempToken) return;
    setError("");
    setSubmitting(true);
    try {
      await confirmMfa(mfaTempToken, mfaCode);
      navigate(from, { replace: true });
    } catch {
      setError("Código inválido. Verifique o Google Authenticator e tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmMfaSetup(e: FormEvent) {
    e.preventDefault();
    if (mfaSetupCode.length !== 6 || !mfaSetupTempToken) return;
    setError("");
    setSubmitting(true);
    try {
      await confirmMfaSetup(mfaSetupTempToken, mfaSetupCode);
      setShowMfaSetup(false);
      navigate(from, { replace: true });
    } catch {
      setError("Código inválido. Verifique o app autenticador e tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmPasswordChange(e: FormEvent) {
    e.preventDefault();
    if (!passwordChangeTempToken || newPassword.length === 0 || newPassword !== confirmNewPassword) return;
    setError("");
    setSubmitting(true);
    try {
      const result = await confirmPasswordChange(passwordChangeTempToken, newPassword, confirmNewPassword);
      setShowPasswordChange(false);
      if (result.mfaRequired && result.tempToken) {
        setMfaTempToken(result.tempToken);
      } else if (result.mfaSetupRequired && result.tempToken) {
        await iniciarConfiguracaoMfa(result.tempToken);
      } else {
        navigate(from, { replace: true });
      }
    } catch (err: any) {
      setError(resolveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  // Evita o "flash" do formulário enquanto a sessão (cookie HttpOnly) é validada no backend.
  // (mas não durante a configuração automática do MFA, que já ocorre autenticado)
  if (encerrandoSessao || isLoading || (isAuthenticated && !showMfaSetup && !showPasswordChange)) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-white dark:bg-[#0a0a0a]">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-300 border-t-[#0055FF] dark:border-neutral-700" />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white dark:bg-[#0a0a0a]">

      {/* ══════════════ ESQUERDO 50% — imagem institucional ══════════════ */}
      <div className="relative hidden h-full w-1/2 overflow-hidden md:block">
        <img
          src={theme === "dark" ? loginDark : loginLight}
          alt="TechDriver — Mobilidade e Confiança"
          className="h-[112%] w-full -translate-y-[7%] object-cover object-top"
        />
      </div>

      {/* ══════════════ DIREITO 50% — formulário ══════════════ */}
      <div className="flex h-full w-full flex-col items-center justify-center overflow-y-auto px-6 py-10 md:w-1/2">

        {/* logo mobile (o painel esquerdo com o wordmark fica oculto abaixo de md) */}
        <div className="mb-6 flex items-center gap-2 md:hidden">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0055FF]">
            <Car className="h-[18px] w-[18px] text-white" />
          </div>
          <span className="text-base font-bold text-neutral-900 dark:text-white">TechDriver</span>
        </div>

        <div className="w-full max-w-sm">
          {showMfaSetup ? (
            <>
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0055FF]/10 text-[#0055FF]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-neutral-900 dark:text-white">Configure a verificação em duas etapas</h2>
                  <p className="text-xs text-neutral-500">Obrigatória para o seu perfil — finalize para acessar sua conta.</p>
                </div>
              </div>

              {loadingQr ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-[#0055FF]" />
                </div>
              ) : mfaSetupData ? (
                <form onSubmit={handleConfirmMfaSetup} className="space-y-4">
                  <div className="flex flex-col items-center gap-3">
                    <img src={mfaSetupData.qrCode} alt="QR Code do MFA" className="h-40 w-40 rounded-lg border border-neutral-200 bg-white p-2 dark:border-neutral-700" />
                    <p className="text-center text-xs text-neutral-500">Abra o Google Authenticator (ou Authy/Microsoft Authenticator) e escaneie o código acima.</p>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(mfaSetupData.secret)}
                      className="flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-neutral-50 px-2.5 py-1 font-mono text-[11px] text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                      title="Copiar código manual"
                    >
                      <Copy className="h-3 w-3" /> {mfaSetupData.secret}
                    </button>
                  </div>

                  <Field
                    label="Código de verificação"
                    value={mfaSetupCode}
                    onChange={(v) => setMfaSetupCode(v.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                  />

                  {error && <ErrorBanner message={error} />}

                  <button type="submit" disabled={submitting || mfaSetupCode.length !== 6}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#0055FF]/30 transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-50">
                    {submitting
                      ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      : <ShieldCheck className="h-4 w-4" />}
                    {submitting ? "Confirmando..." : "Confirmar e Entrar"}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setShowMfaSetup(false); setMfaSetupTempToken(null); setMfaSetupData(null); setMfaSetupCode(""); setError(""); }}
                    className="w-full text-center text-xs font-medium text-neutral-500 transition hover:text-neutral-700 dark:hover:text-neutral-300"
                  >
                    Voltar
                  </button>
                </form>
              ) : (
                error && <ErrorBanner message={error} />
              )}
            </>
          ) : showPasswordChange ? (
            <>
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0055FF]/10 text-[#0055FF]">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-neutral-900 dark:text-white">Defina uma nova senha</h2>
                  <p className="text-xs text-neutral-500">Obrigatório antes de continuar — finalize para acessar sua conta.</p>
                </div>
              </div>

              <form onSubmit={handleConfirmPasswordChange} className="space-y-4">
                <Field label="Nova senha" type={showNewPassword ? "text" : "password"} value={newPassword}
                  onChange={setNewPassword} placeholder="••••••••" autoComplete="new-password">
                  <EyeBtn show={showNewPassword} toggle={() => setShowNewPassword((v) => !v)} />
                </Field>
                <Field label="Confirmar nova senha" type={showNewPassword ? "text" : "password"} value={confirmNewPassword}
                  onChange={setConfirmNewPassword} placeholder="••••••••" autoComplete="new-password" />

                {newPassword.length > 0 && confirmNewPassword.length > 0 && newPassword !== confirmNewPassword && (
                  <p className="text-xs text-red-500">As senhas não coincidem.</p>
                )}

                {error && <ErrorBanner message={error} />}

                <button type="submit" disabled={submitting || !newPassword || newPassword !== confirmNewPassword}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#0055FF]/30 transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-50">
                  {submitting
                    ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    : <KeyRound className="h-4 w-4" />}
                  {submitting ? "Salvando..." : "Salvar e Entrar"}
                </button>
              </form>
            </>
          ) : !mfaTempToken ? (
            <>
              <p className="mb-0.5 text-xs text-neutral-500">Bem-vindo de volta</p>
              <h2 className="mb-6 text-2xl font-bold text-neutral-900 dark:text-white">Acesse sua conta</h2>

              <form onSubmit={handleSubmitCredentials} className="space-y-4">
                <Field label="E-mail" type="email" value={email} onChange={setEmail}
                  placeholder="admin@techdriver.com.br" autoComplete="username" />

                <Field label="Senha" type={showPassword ? "text" : "password"} value={password}
                  onChange={setPassword} placeholder="••••••••" autoComplete="current-password">
                  <EyeBtn show={showPassword} toggle={() => setShowPassword((v) => !v)} />
                </Field>

                <div className="flex items-center justify-between">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-neutral-300 text-[#0055FF] focus:ring-[#0055FF]/30 dark:border-neutral-700 dark:bg-neutral-800"
                    />
                    Salvar senha
                  </label>
                  <button type="button" className="text-xs font-medium text-[#0055FF] transition hover:text-[#1A6BFF]">
                    Esqueci minha senha
                  </button>
                </div>

                {error && <ErrorBanner message={error} />}

                <button type="submit" disabled={submitting || !email || !password}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#0055FF]/30 transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-50">
                  {submitting
                    ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    : <LogIn className="h-4 w-4" />}
                  {submitting ? "Entrando..." : "Entrar"}
                </button>

                {/* Efeitos: sobe + brilho azul, seta desliza, reflexo de luz atravessa, afunda no clique */}
                <a href={SITE_URL}
                  className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-lg border border-neutral-300 px-4 py-2.5 text-sm font-semibold text-neutral-700 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#0055FF] hover:bg-[#0055FF]/5 hover:text-[#0055FF] hover:shadow-lg hover:shadow-[#0055FF]/25 active:translate-y-0 active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-[#0055FF] dark:hover:bg-[#0055FF]/10 dark:hover:text-[#4D8BFF]">
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#0055FF]/20 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[300%] motion-reduce:hidden" />
                  <ArrowLeft className="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1 motion-reduce:transition-none" />
                  Voltar ao Site
                </a>
              </form>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => { setMfaTempToken(null); setMfaCode(""); setError(""); }}
                className="mb-4 flex items-center gap-1.5 text-xs text-neutral-500 transition hover:text-neutral-700 dark:hover:text-neutral-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Voltar
              </button>

              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0055FF]/10 text-[#0055FF]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-neutral-900 dark:text-white">Verificação em duas etapas</h2>
                  <p className="text-xs text-neutral-500">Digite o código do Google Authenticator</p>
                </div>
              </div>

              <form onSubmit={handleSubmitMfa} className="space-y-4">
                <Field
                  label="Código de verificação"
                  value={mfaCode}
                  onChange={(v) => setMfaCode(v.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                />

                {error && <ErrorBanner message={error} />}

                <button type="submit" disabled={submitting || mfaCode.length !== 6}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#0055FF]/30 transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-50">
                  {submitting
                    ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    : <ShieldCheck className="h-4 w-4" />}
                  {submitting ? "Verificando..." : "Verificar"}
                </button>
              </form>
            </>
          )}

          <p className="mt-8 text-center text-[10px] text-neutral-400 dark:text-neutral-700">
            Ao continuar você concorda com nossos{" "}
            <span className="cursor-pointer text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-400">Termos de Uso</span>
            {" "}e{" "}
            <span className="cursor-pointer text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-400">Política de Privacidade</span>
          </p>
        </div>
      </div>
    </div>
  );
}
