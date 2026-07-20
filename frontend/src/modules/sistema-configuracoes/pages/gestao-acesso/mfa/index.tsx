import { useEffect, useState } from "react";
import { ArrowLeft, Shield, ShieldCheck, ShieldOff, Loader2, CheckCircle2, AlertCircle, Copy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { me, setupMfa, verifySetupMfa, disableMfa, MfaSetupResponse } from "../../../../../services/auth.service";

function extractErrorMessage(err: unknown, fallback: string): string {
  const anyErr = err as { response?: { data?: { message?: string | string[] } } };
  const msg = anyErr?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(", ");
  return msg || fallback;
}

const MFAConfig = () => {
  const navigate = useNavigate();

  const [carregando, setCarregando] = useState(true);
  const [ativo, setAtivo] = useState(false);

  const [setup, setSetup] = useState<MfaSetupResponse | null>(null);
  const [gerandoQr, setGerandoQr] = useState(false);
  const [codigoConfirmacao, setCodigoConfirmacao] = useState("");
  const [confirmando, setConfirmando] = useState(false);

  const [mostrarDesativar, setMostrarDesativar] = useState(false);
  const [senhaDesativar, setSenhaDesativar] = useState("");
  const [desativando, setDesativando] = useState(false);

  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  useEffect(() => {
    me()
      .then((u) => setAtivo(!!u.mfaEnabled))
      .catch(() => setErro("Não foi possível carregar o status do MFA."))
      .finally(() => setCarregando(false));
  }, []);

  const iniciarAtivacao = async () => {
    setErro(null);
    setGerandoQr(true);
    try {
      const data = await setupMfa();
      setSetup(data);
    } catch (err) {
      setErro(extractErrorMessage(err, "Não foi possível gerar o QR Code."));
    } finally {
      setGerandoQr(false);
    }
  };

  const confirmarAtivacao = async () => {
    if (codigoConfirmacao.length !== 6) return;
    setErro(null);
    setConfirmando(true);
    try {
      await verifySetupMfa(codigoConfirmacao);
      setAtivo(true);
      setSetup(null);
      setCodigoConfirmacao("");
      setSucesso("MFA ativado com sucesso. A partir do próximo login, o código do Google Authenticator será exigido.");
      setTimeout(() => setSucesso(null), 6000);
    } catch (err) {
      setErro(extractErrorMessage(err, "Código inválido. Verifique o app autenticador e tente novamente."));
    } finally {
      setConfirmando(false);
    }
  };

  const confirmarDesativacao = async () => {
    if (!senhaDesativar) return;
    setErro(null);
    setDesativando(true);
    try {
      await disableMfa(senhaDesativar);
      setAtivo(false);
      setMostrarDesativar(false);
      setSenhaDesativar("");
      setSucesso("MFA desativado com sucesso.");
      setTimeout(() => setSucesso(null), 6000);
    } catch (err) {
      setErro(extractErrorMessage(err, "Não foi possível desativar o MFA."));
    } finally {
      setDesativando(false);
    }
  };

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Autenticação Multi-Fator (MFA)</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Proteja sua conta com um código gerado pelo Google Authenticator, Authy ou Microsoft Authenticator (TOTP — RFC 6238).
        </p>
      </div>

      {sucesso && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-800/50 bg-emerald-900/20 px-4 py-2.5 text-sm text-emerald-400">
          <CheckCircle2 size={16} /> {sucesso}
        </div>
      )}
      {erro && (
        <div className="flex items-center gap-2 rounded-lg border border-red-800/50 bg-red-900/20 px-4 py-2.5 text-sm text-red-400">
          <AlertCircle size={16} /> {erro}
        </div>
      )}

      {carregando ? (
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      ) : (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${ativo ? "bg-emerald-900/30 text-emerald-400" : "bg-neutral-800 text-neutral-500"}`}>
                {ativo ? <ShieldCheck size={20} /> : <ShieldOff size={20} />}
              </div>
              <div>
                <p className="font-semibold text-white">{ativo ? "MFA ativo na sua conta" : "MFA inativo"}</p>
                <p className="text-xs text-neutral-500">{ativo ? "Seu login exige o código do app autenticador." : "Sua conta usa apenas e-mail e senha."}</p>
              </div>
            </div>

            {ativo ? (
              !mostrarDesativar && (
                <button
                  onClick={() => setMostrarDesativar(true)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-800/50 bg-red-900/30 text-red-400 hover:bg-red-900/60 transition-all"
                >
                  Desativar MFA
                </button>
              )
            ) : (
              !setup && (
                <button
                  onClick={() => void iniciarAtivacao()}
                  disabled={gerandoQr}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#0055FF]/40 bg-[#0055FF]/10 text-[#5599FF] hover:bg-[#0055FF]/20 transition-all disabled:opacity-50"
                >
                  {gerandoQr ? <Loader2 size={13} className="animate-spin" /> : <Shield size={13} />}
                  {gerandoQr ? "Gerando..." : "Ativar MFA"}
                </button>
              )
            )}
          </div>

          {/* Fluxo de ativação */}
          {setup && (
            <div className="mt-5 grid gap-5 border-t border-neutral-800 pt-5 sm:grid-cols-2">
              <div className="flex flex-col items-center gap-3">
                <img src={setup.qrCode} alt="QR Code do MFA" className="h-44 w-44 rounded-lg border border-neutral-700 bg-white p-2" />
                <button
                  onClick={() => navigator.clipboard.writeText(setup.secret)}
                  className="flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 font-mono text-xs text-neutral-300 transition hover:bg-neutral-700"
                  title="Copiar código manual"
                >
                  <Copy size={11} /> {setup.secret}
                </button>
              </div>
              <div className="space-y-3">
                <ol className="list-decimal space-y-1.5 pl-4 text-xs text-neutral-400">
                  <li>Abra o Google Authenticator (ou outro app TOTP).</li>
                  <li>Escaneie o QR Code ao lado ou insira o código manual.</li>
                  <li>Digite abaixo o código de 6 dígitos gerado pelo app.</li>
                </ol>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-neutral-400">Código de verificação</label>
                  <input
                    value={codigoConfirmacao}
                    onChange={(e) => setCodigoConfirmacao(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    inputMode="numeric"
                    className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm tracking-[0.3em] text-white outline-none focus:border-[#0055FF]"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => { setSetup(null); setCodigoConfirmacao(""); }}
                    className="rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:bg-neutral-900"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => void confirmarAtivacao()}
                    disabled={codigoConfirmacao.length !== 6 || confirmando}
                    className="flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50"
                  >
                    {confirmando && <Loader2 size={13} className="animate-spin" />}
                    {confirmando ? "Confirmando..." : "Confirmar e Ativar"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Fluxo de desativação */}
          {mostrarDesativar && (
            <div className="mt-5 space-y-3 border-t border-neutral-800 pt-5">
              <label className="block text-xs font-medium text-neutral-400">Confirme sua senha atual para desativar o MFA</label>
              <input
                type="password"
                value={senhaDesativar}
                onChange={(e) => setSenhaDesativar(e.target.value)}
                placeholder="••••••••"
                className="w-full max-w-xs rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#0055FF]"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => { setMostrarDesativar(false); setSenhaDesativar(""); }}
                  className="rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:bg-neutral-900"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => void confirmarDesativacao()}
                  disabled={!senhaDesativar || desativando}
                  className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                >
                  {desativando && <Loader2 size={13} className="animate-spin" />}
                  {desativando ? "Desativando..." : "Confirmar Desativação"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-neutral-600">
        Método: TOTP (RFC 6238) — compatível com Google Authenticator, Authy, Microsoft Authenticator.
        Perfis Master Admin, Super Admin e Financeiro não podem desativar o MFA.
      </p>
    </div>
  );
};

export default MFAConfig;
