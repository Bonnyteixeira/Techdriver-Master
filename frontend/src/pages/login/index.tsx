import { useState, useEffect, FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Eye, EyeOff, LogIn, AlertCircle, CheckCircle,
  MapPin, Users, Car, TrendingUp, Shield, Zap,
  Globe, BarChart3, Bell, ChevronRight, Building2,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import api from "../../services/api";

type Tab = "login" | "cadastro";

const Feature = ({ icon: Icon, title, desc }: { icon: React.ElementType; title: string; desc: string }) => (
  <div className="flex items-start gap-2.5">
    <div className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
      <Icon className="w-3.5 h-3.5 text-blue-400" />
    </div>
    <div>
      <p className="text-xs font-semibold text-neutral-100">{title}</p>
      <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">{desc}</p>
    </div>
  </div>
);

/* input compacto */
const Field = ({
  label, type = "text", value, onChange, placeholder, autoComplete, required = true, children,
}: {
  label: string; type?: string; value: string; onChange: (v: string) => void;
  placeholder?: string; autoComplete?: string; required?: boolean; children?: React.ReactNode;
}) => (
  <div>
    <label className="block text-[11px] font-medium text-neutral-400 mb-1">{label}</label>
    <div className="relative">
      <input
        type={type} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder} autoComplete={autoComplete} required={required}
        className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 pr-9 text-sm text-neutral-100 placeholder-neutral-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
      />
      {children}
    </div>
  </div>
);

const EyeBtn = ({ show, toggle }: { show: boolean; toggle: () => void }) => (
  <button type="button" onClick={toggle}
    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 transition">
    {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
  </button>
);

export default function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string })?.from || "/dashboard-corporativo";

  useEffect(() => {
    if (!isLoading && isAuthenticated) navigate(from, { replace: true });
  }, [isAuthenticated, isLoading, navigate, from]);

  const [tab, setTab] = useState<Tab>("login");

  /* login */
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  /* cadastro */
  const [cadNome, setCadNome] = useState("");
  const [cadEmpresa, setCadEmpresa] = useState("");
  const [cadCNPJ, setCadCNPJ] = useState("");
  const [cadTelefone, setCadTelefone] = useState("");
  const [cadEmail, setCadEmail] = useState("");
  const [cadCidade, setCadCidade] = useState("");
  const [cadUF, setCadUF] = useState("");
  const [cadSenha, setCadSenha] = useState("");
  const [cadConfirmar, setCadConfirmar] = useState("");
  const [showCadPwd, setShowCadPwd] = useState(false);
  const [showCadConf, setShowCadConf] = useState(false);
  const [cadError, setCadError] = useState("");
  const [cadSuccess, setCadSuccess] = useState(false);
  const [cadLoading, setCadLoading] = useState(false);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);
    try {
      await login(loginEmail, loginPassword);
      navigate(from, { replace: true });
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message || err?.message || String(err);
      if (status === 429) {
        setLoginError("Muitas tentativas. Aguarde 1 minuto e tente novamente.");
      } else if (status === 401 || status === 403) {
        setLoginError("E-mail ou senha inválidos. Verifique suas credenciais.");
      } else if (!status) {
        setLoginError(`Erro de conexão: não foi possível alcançar o servidor (${msg}). Verifique se o backend está rodando.`);
      } else {
        setLoginError(`Erro ${status}: ${msg}`);
      }
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleCadastro(e: FormEvent) {
    e.preventDefault();
    setCadError("");
    if (cadSenha !== cadConfirmar) { setCadError("As senhas não conferem."); return; }
    if (cadSenha.length < 8) { setCadError("A senha deve ter pelo menos 8 caracteres."); return; }
    setCadLoading(true);
    try {
      await api.post("/leads/contact", {
        name: cadNome,
        email: cadEmail,
        whatsapp: cadTelefone,
        city: cadCidade,
        state: cadUF,
        interest: `Acesso ao Painel: ${cadEmpresa}`.slice(0, 80),
      });
      setCadSuccess(true);
    } catch {
      setCadError("Não foi possível enviar a solicitação. Tente novamente.");
    } finally {
      setCadLoading(false);
    }
  }

  function maskCNPJ(v: string) {
    return v.replace(/\D/g, "").slice(0, 14)
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }
  function maskTel(v: string) {
    return v.replace(/\D/g, "").slice(0, 11)
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{5})(\d{1,4})$/, "$1-$2");
  }

  const pwdChecks = [
    { ok: cadSenha.length >= 8,        label: "8+ chars" },
    { ok: /[A-Z]/.test(cadSenha),      label: "Maiúscula" },
    { ok: /[0-9]/.test(cadSenha),      label: "Número" },
    { ok: /[^A-Za-z0-9]/.test(cadSenha), label: "Especial" },
  ];

  const switchTab = (t: Tab) => { setTab(t); setLoginError(""); setCadError(""); setCadSuccess(false); };

  return (
    /* h-screen + overflow-hidden = sem scroll em nenhuma situação */
    <div className="h-screen w-screen flex overflow-hidden bg-[#0a0a0a]">

      {/* ══════════════ ESQUERDO 50% — showcase ══════════════ */}
      <div className="hidden lg:flex w-1/2 h-full flex-col relative overflow-hidden">
        {/* grade */}
        <div className="absolute inset-0 opacity-[0.03]"
          style={{ backgroundImage: "linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)", backgroundSize: "40px 40px" }} />
        {/* brilho */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[480px] rounded-full bg-blue-600/10 blur-[100px] pointer-events-none" />
        {/* separador */}
        <div className="absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-neutral-800 to-transparent" />

        <div className="relative z-10 flex flex-col h-full px-10 py-8 justify-between">
          {/* logo */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/40">
              <Car className="w-4.5 h-4.5 text-white" style={{ width: 18, height: 18 }} />
            </div>
            <div>
              <p className="text-base font-bold text-white tracking-tight leading-none">TechDriver</p>
              <p className="text-[9px] text-neutral-500 uppercase tracking-widest">Painel Master</p>
            </div>
          </div>

          {/* headline */}
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-600/15 border border-blue-500/30 text-blue-400 text-[11px] font-medium mb-3">
              <Zap className="w-3 h-3" /> Plataforma SaaS Multi-Tenant
            </div>
            <h1 className="text-3xl font-extrabold text-white leading-tight tracking-tight">
              Gerencie toda a sua operação de{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-blue-600">
                mobilidade urbana
              </span>
            </h1>
            <p className="text-neutral-400 text-xs mt-3 leading-relaxed max-w-xs">
              Dashboard completo para franquias, motoristas, passageiros, finanças e rastreamento em tempo real.
            </p>
          </div>

          {/* features */}
          <div className="grid grid-cols-1 gap-3">
            <Feature icon={Globe}     title="Multi-Empresa & Franquias"  desc="Múltiplas unidades com isolamento total de dados por tenant." />
            <Feature icon={BarChart3} title="Analytics em Tempo Real"    desc="Corridas, receita, heatmap e avaliações ao vivo." />
            <Feature icon={Shield}    title="Segurança & Conformidade"   desc="RBAC com 9 perfis, JWT, MFA e auditoria completa." />
            <Feature icon={Bell}      title="Notificações Multicanal"    desc="Push, e-mail, SMS e in-app. Alertas automáticos por evento." />
          </div>

          {/* stats */}
          <div className="border-t border-neutral-800 pt-5">
            <div className="grid grid-cols-3 gap-4 text-center">
              {[["180+", "Cidades"], ["12k+", "Motoristas"], ["2M+", "Corridas/mês"]].map(([v, l]) => (
                <div key={l}>
                  <p className="text-xl font-extrabold text-white">{v}</p>
                  <p className="text-[10px] text-neutral-500 mt-0.5">{l}</p>
                </div>
              ))}
            </div>
          </div>

          {/* rodapé esquerdo */}
          <p className="text-[10px] text-neutral-700">
            © {new Date().getFullYear()} TechDriver · v1.0 · Todos os direitos reservados
          </p>
        </div>
      </div>

      {/* ══════════════ DIREITO 50% — formulários ══════════════ */}
      <div className="w-full lg:w-1/2 h-full flex flex-col items-center justify-center px-6 overflow-hidden">

        {/* logo mobile */}
        <div className="lg:hidden flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center">
            <Car className="w-4 h-4 text-white" />
          </div>
          <span className="text-base font-bold text-white">TechDriver</span>
        </div>

        <div className="w-full max-w-md">
          <p className="text-neutral-500 text-xs mb-0.5">Bem-vindo de volta</p>
          <h2 className="text-xl font-bold text-white mb-4">
            {tab === "login" ? "Acesse sua conta" : "Crie sua conta"}
          </h2>

          {/* tabs */}
          <div className="flex bg-neutral-900 border border-neutral-800 rounded-xl p-1 mb-4">
            {(["login", "cadastro"] as Tab[]).map((t) => (
              <button key={t} onClick={() => switchTab(t)}
                className={`flex-1 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                  tab === t ? "bg-blue-600 text-white shadow-md shadow-blue-600/30" : "text-neutral-400 hover:text-neutral-200"
                }`}>
                {t === "login" ? "Entrar" : "Cadastro"}
              </button>
            ))}
          </div>

          {/* ── LOGIN ── */}
          {tab === "login" && (
            <form onSubmit={handleLogin} className="space-y-3">
              <Field label="E-mail" type="email" value={loginEmail} onChange={setLoginEmail}
                placeholder="admin@techdriver.com.br" autoComplete="email" />

              <Field label="Senha" type={showLoginPwd ? "text" : "password"} value={loginPassword}
                onChange={setLoginPassword} placeholder="••••••••" autoComplete="current-password">
                <EyeBtn show={showLoginPwd} toggle={() => setShowLoginPwd((v) => !v)} />
              </Field>

              <div className="flex justify-end -mt-1">
                <button type="button" className="text-[11px] text-blue-400 hover:text-blue-300 transition">
                  Esqueci minha senha
                </button>
              </div>

              {loginError && (
                <div className="flex items-start gap-2 p-2.5 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-xs">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <button type="submit" disabled={loginLoading || !loginEmail || !loginPassword}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg px-4 py-2.5 text-sm transition shadow-md shadow-blue-600/30">
                {loginLoading
                  ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : <LogIn className="w-4 h-4" />}
                {loginLoading ? "Entrando..." : "Entrar"}
              </button>

              <p className="text-center text-xs text-neutral-500 pt-1">
                Ainda não tem conta?{" "}
                <button type="button" onClick={() => switchTab("cadastro")}
                  className="text-blue-400 hover:text-blue-300 transition font-medium">
                  Cadastre-se aqui
                </button>
              </p>
            </form>
          )}

          {/* ── CADASTRO ── */}
          {tab === "cadastro" && !cadSuccess && (
            <form onSubmit={handleCadastro}>
              {/* seção responsável */}
              <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold flex items-center gap-1.5 mb-2">
                <Users className="w-3 h-3" /> Responsável
              </p>
              <div className="grid grid-cols-2 gap-2.5 mb-2.5">
                <Field label="Nome completo" value={cadNome} onChange={setCadNome} placeholder="João da Silva" />
                <Field label="E-mail" type="email" value={cadEmail} onChange={setCadEmail}
                  placeholder="joao@empresa.com.br" autoComplete="email" />
                <Field label="Telefone / WhatsApp" type="tel" value={cadTelefone}
                  onChange={(v) => setCadTelefone(maskTel(v))} placeholder="(11) 99999-9999" autoComplete="tel" />
                <Field label="CNPJ" value={cadCNPJ} onChange={(v) => setCadCNPJ(maskCNPJ(v))}
                  placeholder="00.000.000/0001-00" />
              </div>

              {/* seção empresa */}
              <div className="border-t border-neutral-800 pt-2.5 mb-2">
                <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold flex items-center gap-1.5 mb-2">
                  <Building2 className="w-3 h-3" /> Empresa
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2">
                    <Field label="Nome da empresa / franquia" value={cadEmpresa} onChange={setCadEmpresa}
                      placeholder="Minha Empresa Ltda." />
                  </div>
                  <Field label="Cidade" value={cadCidade} onChange={setCadCidade} placeholder="São Paulo" required={false} />
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-400 mb-1">Estado</label>
                    <select value={cadUF} onChange={(e) => setCadUF(e.target.value)}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition">
                      <option value="">UF</option>
                      {["AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO"].map((uf) => (
                        <option key={uf}>{uf}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* seção senha */}
              <div className="border-t border-neutral-800 pt-2.5 mb-2.5">
                <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold flex items-center gap-1.5 mb-2">
                  <Shield className="w-3 h-3" /> Segurança
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Senha" type={showCadPwd ? "text" : "password"} value={cadSenha}
                    onChange={setCadSenha} placeholder="Mín. 8 caracteres" autoComplete="new-password">
                    <EyeBtn show={showCadPwd} toggle={() => setShowCadPwd((v) => !v)} />
                  </Field>
                  <Field label="Confirmar senha" type={showCadConf ? "text" : "password"} value={cadConfirmar}
                    onChange={setCadConfirmar} placeholder="Repita a senha" autoComplete="new-password">
                    <EyeBtn show={showCadConf} toggle={() => setShowCadConf((v) => !v)} />
                  </Field>
                </div>

                {/* indicadores de força — linha única */}
                {cadSenha.length > 0 && (
                  <div className="flex items-center gap-3 mt-2">
                    {pwdChecks.map(({ ok, label }) => (
                      <div key={label} className="flex items-center gap-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${ok ? "bg-emerald-400" : "bg-neutral-700"}`} />
                        <span className={`text-[10px] ${ok ? "text-emerald-400" : "text-neutral-600"}`}>{label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {cadError && (
                <div className="flex items-start gap-2 p-2.5 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-xs mb-2.5">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{cadError}</span>
                </div>
              )}

              <button type="submit"
                disabled={cadLoading || !cadNome || !cadEmail || !cadSenha || !cadConfirmar || !cadEmpresa || !cadCNPJ}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg px-4 py-2.5 text-sm transition shadow-md shadow-blue-600/30">
                {cadLoading
                  ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : <ChevronRight className="w-4 h-4" />}
                {cadLoading ? "Enviando solicitação..." : "Solicitar acesso"}
              </button>

              <p className="text-center text-xs text-neutral-500 mt-2">
                Já tem conta?{" "}
                <button type="button" onClick={() => switchTab("login")}
                  className="text-blue-400 hover:text-blue-300 transition font-medium">
                  Entrar agora
                </button>
              </p>
            </form>
          )}

          {/* ── SUCESSO CADASTRO ── */}
          {tab === "cadastro" && cadSuccess && (
            <div className="text-center py-2">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-600/20 border border-emerald-500/30 mb-4">
                <CheckCircle className="w-7 h-7 text-emerald-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-1.5">Solicitação enviada!</h3>
              <p className="text-xs text-neutral-400 leading-relaxed mb-4">
                Nossa equipe comercial entrará em contato em até{" "}
                <span className="text-white font-medium">24 horas úteis</span> para ativar sua conta.
              </p>
              <div className="grid grid-cols-2 gap-2 mb-4">
                {[
                  { icon: MapPin,     label: "Cidades",    desc: "Acesso total à sua região" },
                  { icon: TrendingUp, label: "Analytics",  desc: "Dashboard em tempo real" },
                  { icon: Users,      label: "Motoristas", desc: "Gestão completa" },
                  { icon: Shield,     label: "Segurança",  desc: "Dados isolados por tenant" },
                ].map(({ icon: Icon, label, desc }) => (
                  <div key={label} className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 text-left">
                    <Icon className="w-3.5 h-3.5 text-blue-400 mb-1" />
                    <p className="text-xs font-semibold text-neutral-200">{label}</p>
                    <p className="text-[10px] text-neutral-500">{desc}</p>
                  </div>
                ))}
              </div>
              <button
                onClick={() => { setCadSuccess(false); switchTab("login"); setCadNome(""); setCadEmail(""); setCadSenha(""); setCadConfirmar(""); setCadEmpresa(""); setCadCNPJ(""); setCadTelefone(""); setCadCidade(""); setCadUF(""); }}
                className="text-sm text-blue-400 hover:text-blue-300 transition font-medium">
                Voltar ao login
              </button>
            </div>
          )}

          {/* rodapé direito */}
          <p className="text-center text-[10px] text-neutral-700 mt-4">
            Ao continuar você concorda com nossos{" "}
            <span className="text-neutral-500 cursor-pointer hover:text-neutral-400">Termos de Uso</span>
            {" "}e{" "}
            <span className="text-neutral-500 cursor-pointer hover:text-neutral-400">Política de Privacidade</span>
          </p>
        </div>
      </div>
    </div>
  );
}
