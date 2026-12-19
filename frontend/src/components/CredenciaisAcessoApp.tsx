import React, { useState } from "react";
import { AlertTriangle, Check, Copy, KeyRound, Mail, Smartphone } from "lucide-react";
import type { AcessoAppCredenciais } from "../services/acesso-app.types";

// Login + senha temporária do app gerados no cadastro manual (ou em "Gerar
// nova senha") de motorista/passageiro. A senha só existe nesta resposta — o
// backend guarda apenas o hash — então o painel avisa para repassar agora.
interface Props {
  credenciais: AcessoAppCredenciais;
  perfil: "MOTORISTA" | "PASSAGEIRO";
}

function CampoCopiavel({ label, valor }: { label: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
    } catch { /* navegador sem permissão de clipboard: o valor segue visível */ }
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2">
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wider text-neutral-500">{label}</p>
        <p className="truncate font-mono text-sm text-white">{valor}</p>
      </div>
      <button type="button" onClick={copiar} className="flex shrink-0 items-center gap-1 rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-300 hover:border-blue-500 hover:text-white">
        {copiado ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
        {copiado ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}

// RN-036 — a franquia ainda não atende este perfil pelo app: o login fica
// bloqueado (o app mostra "serviço indisponível") até a configuração terminar.
function AvisoOperacaoNaoLiberada({ credenciais, quem }: { credenciais: AcessoAppCredenciais; quem: string }) {
  if (credenciais.appLiberado !== false) return null;
  return (
    <div className="rounded-lg border border-amber-800/40 bg-amber-950/20 p-3 text-xs text-amber-200">
      <div className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle size={14} /> O app ainda não está liberado para {quem}s nesta franquia</div>
      O acesso já está criado, mas o login só vai funcionar depois que a operação concluir a configuração. Falta:
      <ul className="mt-1 list-disc pl-5">
        {(credenciais.pendenciasOperacao ?? []).map((p) => <li key={p}>{p}</li>)}
      </ul>
    </div>
  );
}

const CredenciaisAcessoApp: React.FC<Props> = ({ credenciais, perfil }) => {
  const quem = perfil === "MOTORISTA" ? "motorista" : "passageiro";

  if (credenciais.contaExistente || !credenciais.senhaTemporaria) {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-blue-800/40 bg-blue-950/20 p-4 text-sm text-blue-200">
          <div className="mb-1 flex items-center gap-2 font-semibold"><Smartphone size={16} /> Conta do app já existente</div>
          O e-mail <span className="font-mono">{credenciais.login}</span> já tinha uma conta no app nesta franquia. O perfil de {quem} foi
          vinculado a ela: o usuário entra com a senha que já usa.
        </div>
        <AvisoOperacaoNaoLiberada credenciais={credenciais} quem={quem} />
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-emerald-800/40 bg-emerald-950/15 p-4">
      <AvisoOperacaoNaoLiberada credenciais={credenciais} quem={quem} />
      <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
        <KeyRound size={16} /> Acesso ao app gerado
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <CampoCopiavel label="Login (e-mail)" valor={credenciais.login} />
        <CampoCopiavel label="Senha temporária" valor={credenciais.senhaTemporaria} />
      </div>
      <ul className="space-y-1 text-xs text-neutral-300">
        <li>• No primeiro acesso o app exige que o {quem} crie uma senha nova.</li>
        {perfil === "MOTORISTA"
          ? <li>• Depois disso o app mostra o que falta no cadastro (dados e documentos) para ele completar. A aprovação continua sendo feita aqui no painel.</li>
          : <li>• Depois disso o app pede o aceite dos termos de uso antes de liberar as corridas.</li>}
        <li className="flex items-center gap-1">
          <Mail size={12} />
          {credenciais.emailEnviado
            ? <span>As credenciais também foram enviadas para o e-mail do {quem}.</span>
            : <span className="text-amber-300">O envio por e-mail não está ativo: repasse o login e a senha ao {quem}.</span>}
        </li>
        <li className="text-amber-300">• Esta senha não será exibida de novo. Se perder, use "Gerar nova senha do app".</li>
      </ul>
    </div>
  );
};

export default CredenciaisAcessoApp;

// "Gerar nova senha do app" (tela de detalhes). Quem ainda não tem login
// (cadastros antigos do painel) ganha a conta agora; quem já tem recebe nova
// senha temporária, a sessão aberta no app cai e a troca volta a ser exigida.
export const BotaoGerarAcessoApp: React.FC<{
  perfil: "MOTORISTA" | "PASSAGEIRO";
  temConta: boolean;
  gerar: () => Promise<AcessoAppCredenciais>;
  onGerado?: () => void;
}> = ({ perfil, temConta, gerar, onGerado }) => {
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [resultado, setResultado] = useState<AcessoAppCredenciais | null>(null);
  const quem = perfil === "MOTORISTA" ? "motorista" : "passageiro";

  const fechar = () => { setAberto(false); setResultado(null); setErro(""); };
  const confirmar = async () => {
    setCarregando(true);
    setErro("");
    try {
      setResultado(await gerar());
      onGerado?.();
    } catch (e: any) {
      const m = e?.response?.data?.message;
      setErro(Array.isArray(m) ? m.join(" · ") : (m ?? "Não foi possível gerar o acesso ao app."));
    } finally {
      setCarregando(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="inline-flex items-center gap-1.5 self-start rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:border-blue-500 hover:text-white sm:self-auto">
        <KeyRound size={15} /> {temConta ? "Gerar nova senha do app" : "Gerar acesso ao app"}
      </button>
      {aberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={fechar}>
          <div className="w-full max-w-xl space-y-4 rounded-2xl border border-neutral-800 bg-neutral-950 p-5 text-white" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold">{temConta ? "Gerar nova senha do app" : "Gerar acesso ao app"}</h3>
            {resultado ? (
              <CredenciaisAcessoApp credenciais={resultado} perfil={perfil} />
            ) : (
              <p className="text-sm text-neutral-300">
                {temConta
                  ? `Uma nova senha temporária será gerada. A senha atual do ${quem} deixa de funcionar, a sessão aberta no app é encerrada e ele terá que criar uma senha nova no próximo acesso.`
                  : `Este ${quem} ainda não tem login no app. Será criado um acesso com o e-mail do cadastro e uma senha temporária, com troca obrigatória no primeiro acesso.`}
              </p>
            )}
            {erro && <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">{erro}</div>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={fechar} className="rounded-lg border border-neutral-700 px-3.5 py-2 text-sm text-neutral-300 hover:text-white">
                {resultado ? "Fechar" : "Cancelar"}
              </button>
              {!resultado && (
                <button type="button" onClick={confirmar} disabled={carregando} className="rounded-lg bg-[#0055FF] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-60">
                  {carregando ? "Gerando..." : "Gerar"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
