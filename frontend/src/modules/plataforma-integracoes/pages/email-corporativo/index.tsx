import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, Save, XCircle } from "lucide-react";
import { settingsService } from "../../../../services/settings.service";
import api from "../../../../services/api";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ConfirmarSenhaModal } from "../../components/shared";

// Remetente é salvo como uma única string "Nome <email>" (mesmo formato de EMAIL_FROM
// no .env), mas editado aqui como dois campos separados por conveniência.
function montarRemetente(nome: string, email: string): string {
  return nome.trim() ? `${nome.trim()} <${email.trim()}>` : email.trim();
}

function separarRemetente(valor: string): { nome: string; email: string } {
  const match = valor.match(/^(.*)<(.+)>$/);
  if (match) return { nome: match[1].trim(), email: match[2].trim() };
  return { nome: "", email: valor.trim() };
}

const EmailCorporativo: React.FC = () => {
  const [nomeRemetente, setNomeRemetente] = useState("");
  const [emailRemetente, setEmailRemetente] = useState("");
  const [carregado, setCarregado] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const [emailTeste, setEmailTeste] = useState("");
  const [testando, setTestando] = useState(false);
  const [resultadoTeste, setResultadoTeste] = useState<{ sent: boolean; from: string; error?: string } | null>(null);

  useEffect(() => {
    settingsService.getAll()
      .then((s) => {
        const { nome, email } = separarRemetente(s.EMAIL_FROM ?? "");
        setNomeRemetente(nome);
        setEmailRemetente(email);
      })
      .finally(() => setCarregado(true));
  }, []);

  const salvar = async () => {
    setErroSalvar(null);
    try {
      await settingsService.update({ EMAIL_FROM: montarRemetente(nomeRemetente, emailRemetente) });
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2500);
    } catch (err: any) {
      setErroSalvar(err?.response?.data?.message || "Não foi possível salvar. Verifique se o backend está rodando e tente novamente.");
    }
  };

  const testarEnvio = async () => {
    setTestando(true);
    setResultadoTeste(null);
    try {
      const { data } = await api.post("/settings/test-email", { to: emailTeste.trim() });
      setResultadoTeste(data.data);
    } catch (err: any) {
      setResultadoTeste({ sent: false, from: "", error: err?.response?.data?.message || "Não foi possível testar agora." });
    } finally {
      setTestando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader
        title="E-mail Corporativo"
        subtitle="Remetente usado em todos os e-mails automáticos do sistema: redefinição de senha, credenciais de novos franqueados/funcionários, notificações de corrida."
        helpKey="plataforma_integracoes.email_corporativo"
      />
      <PlataformaTopNav />

      <SectionCard title="Remetente Global" description="Aplicado a toda a rede — franquias não têm remetente próprio, o e-mail é sempre enviado em nome da empresa dona da plataforma.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-400">Nome de exibição</label>
            <input
              type="text"
              value={nomeRemetente}
              onChange={(e) => { setNomeRemetente(e.target.value); setResultadoTeste(null); }}
              placeholder={carregado ? "TechDriver" : "Carregando..."}
              disabled={!carregado}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 px-3.5 text-sm text-white outline-none focus:border-[#0055FF] disabled:opacity-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-400">E-mail remetente</label>
            <input
              type="email"
              value={emailRemetente}
              onChange={(e) => { setEmailRemetente(e.target.value); setResultadoTeste(null); }}
              placeholder={carregado ? "contato@suaempresa.com.br" : "Carregando..."}
              disabled={!carregado}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 px-3.5 font-mono text-sm text-white outline-none focus:border-[#0055FF] disabled:opacity-50"
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <button
            onClick={() => setConfirmando(true)}
            disabled={!carregado || !emailRemetente.trim()}
            className="flex items-center gap-2 rounded-xl bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
          >
            <Save size={14} /> Salvar
          </button>
        </div>

        {salvo && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 size={12} /> Salvo com sucesso!</p>}
        {erroSalvar && <p className="mt-2 flex items-center gap-1 text-xs text-red-400"><XCircle size={12} /> {erroSalvar}</p>}

        <p className="mt-4 rounded-lg border border-neutral-800 bg-neutral-950 p-3 text-xs text-neutral-500">
          O envio real depende de <code className="text-neutral-300">RESEND_API_KEY</code> configurada no ambiente do servidor, e de o domínio deste e-mail estar verificado na conta do Resend — trocar o remetente aqui não substitui essa configuração de infraestrutura.
        </p>
      </SectionCard>

      <SectionCard
        title="Testar Envio"
        description="Chamada real ao Resend com o remetente salvo acima — não é uma simulação."
      >
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="email"
            value={emailTeste}
            onChange={(e) => setEmailTeste(e.target.value)}
            placeholder="Enviar teste para..."
            className="min-w-[260px] flex-1 rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 px-3.5 text-sm text-white outline-none focus:border-[#0055FF]"
          />
          <button
            onClick={() => void testarEnvio()}
            disabled={!emailTeste.trim() || testando}
            className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {testando ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Enviar Teste
          </button>
        </div>
        {resultadoTeste && (
          <p className={`mt-2 flex items-center gap-1 text-xs ${resultadoTeste.sent ? "text-emerald-400" : "text-red-400"}`}>
            {resultadoTeste.sent ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
            {resultadoTeste.sent ? `Enviado a partir de ${resultadoTeste.from}` : resultadoTeste.error}
          </p>
        )}
      </SectionCard>

      {confirmando && (
        <ConfirmarSenhaModal
          modulo="E-mail Corporativo"
          acao="Atualizou o remetente global de e-mails do sistema"
          onCancel={() => setConfirmando(false)}
          onConfirmed={() => { setConfirmando(false); void salvar(); }}
        />
      )}
    </div>
  );
};

export default EmailCorporativo;
