import React, { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, PlugZap, XCircle } from "lucide-react";
import { configuracoesNotificacoesService, FcmStatus } from "../../../../services/central-notificacoes-mock.service";
import { CentralNotifPageHeader, CentralNotifTopNav, SectionCard, StatTile } from "../../components/shared";

const Configuracoes: React.FC = () => {
  const [status, setStatus] = useState<FcmStatus | null>(null);
  const [carregado, setCarregado] = useState(false);
  const [serviceAccountJson, setServiceAccountJson] = useState("");
  const [visivel, setVisivel] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [resultado, setResultado] = useState<{ success: boolean; message: string } | null>(null);

  const carregarStatus = () => configuracoesNotificacoesService.getStatus().then(setStatus).catch(() => setStatus({ configured: false, projectId: null }));

  useEffect(() => { carregarStatus().finally(() => setCarregado(true)); }, []);

  const salvar = async () => {
    if (!serviceAccountJson.trim()) return;
    setSalvando(true);
    setResultado(null);
    try {
      const resposta = await configuracoesNotificacoesService.salvarServiceAccount(serviceAccountJson.trim());
      setResultado({ success: resposta.success, message: resposta.message });
      setStatus(resposta.data);
      if (resposta.success) setServiceAccountJson("");
    } catch (err: any) {
      setResultado({ success: false, message: err?.response?.data?.message || "Não foi possível salvar. Verifique se o backend está rodando." });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralNotifPageHeader title="Configurações" subtitle="Integração com o provedor de Push Notifications." helpKey="central_notificacoes.push" />
      <CentralNotifTopNav />

      <SectionCard title="Firebase Cloud Messaging (FCM)" description="Único provedor de push suportado hoje. Cole abaixo o JSON da conta de serviço baixado no console do Firebase (Configurações do projeto → Contas de serviço → Gerar nova chave privada).">
        <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5 text-xs text-neutral-400">
          Este é o projeto Firebase da <strong className="text-neutral-200">sua franquia</strong>, independente do projeto usado pela Matriz para notificar todo o ecossistema. Cada
          franquia mantém seu próprio projeto — sem herdar nem compartilhar credenciais entre si.
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <StatTile
            icon={<PlugZap size={18} />}
            label="Status"
            value={!carregado || !status ? "—" : status.configured ? "Configurado" : "Não configurado"}
            accent={!carregado || !status ? "text-neutral-400" : status.configured ? "text-emerald-400" : "text-red-400"}
          />
          <StatTile
            icon={<CheckCircle2 size={18} />}
            label="Projeto Firebase"
            value={status?.projectId ?? "—"}
            accent="text-[#3C82FF]"
          />
        </div>

        <div className="mt-4">
          <label className="mb-1.5 block text-sm font-medium text-neutral-400">JSON da Conta de Serviço</label>
          <div className="relative">
            <textarea
              value={serviceAccountJson}
              onChange={(e) => { setServiceAccountJson(e.target.value); setResultado(null); }}
              placeholder='{"type": "service_account", "project_id": "...", "client_email": "...", "private_key": "..."}'
              rows={8}
              className="w-full resize-y rounded-lg border border-neutral-700 bg-neutral-800 p-3 pr-10 font-mono text-xs text-white outline-none focus:border-[#0055FF]"
              style={visivel ? undefined : { filter: "blur(4px)" }}
            />
            <button type="button" onClick={() => setVisivel((v) => !v)} className="absolute right-2.5 top-2.5 text-neutral-500 hover:text-white">
              {visivel ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={() => void salvar()} disabled={salvando || !serviceAccountJson.trim()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-50">
            {salvando ? "Salvando..." : "Salvar e Ativar"}
          </button>
          {resultado && (
            <span className={`flex items-center gap-1.5 text-sm ${resultado.success ? "text-emerald-400" : "text-red-400"}`}>
              {resultado.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />} {resultado.message}
            </span>
          )}
        </div>

        <p className="mt-4 text-xs text-neutral-500">
          As credenciais são gravadas no servidor vinculadas à sua franquia e o Firebase Admin é reinicializado imediatamente — sem precisar reiniciar o backend.
          Mesmo com o FCM configurado, o envio efetivo a motoristas e passageiros depende de cada um ter um token de dispositivo registrado — o que exige o
          aplicativo mobile (ainda não lançado). Ver módulo → Histórico/Dashboard para o aviso completo.
        </p>
      </SectionCard>
    </div>
  );
};

export default Configuracoes;
