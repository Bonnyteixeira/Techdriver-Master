import React, { useEffect, useState } from "react";
import { CheckCircle2, Clock } from "lucide-react";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesContabilidadeService, ConfiguracoesContabilidade } from "../../../../services/contabilidade-mock.service";
import { ContabPageHeader, ContabTopNav, SectionCard } from "../../components/shared";

const Toggle: React.FC<{ ativo: boolean; onChange: (v: boolean) => void; disabled?: boolean }> = ({ ativo, onChange, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => onChange(!ativo)}
    className={`relative h-6 w-12 rounded-full border transition-all disabled:opacity-40 ${ativo ? "border-[#0047DD] bg-[#0055FF]" : "border-neutral-600 bg-neutral-700"}`}
  >
    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ativo ? "left-6" : "left-0.5"}`} />
  </button>
);

const Linha: React.FC<{ titulo: string; descricao: string; children: React.ReactNode }> = ({ titulo, descricao, children }) => (
  <div className="flex items-center justify-between gap-4 py-3">
    <div>
      <p className="text-sm font-semibold text-white">{titulo}</p>
      <p className="text-xs text-neutral-500">{descricao}</p>
    </div>
    {children}
  </div>
);

const selectCls = "rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500";

const Configuracoes: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesContabilidade | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { configuracoesContabilidadeService.get().then(setConfig); }, []);

  const set = <K extends keyof ConfiguracoesContabilidade>(key: K, value: ConfiguracoesContabilidade[K]) => {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
  };

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    await configuracoesContabilidadeService.update(config);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  if (!config) {
    return (
      <div className="space-y-6 p-6 text-white">
        <ContabPageHeader title="Configurações" />
        <ContabTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader title="Configurações" subtitle="Políticas de segurança, notificações e integrações do módulo." />
      <ContabTopNav />

      <div className="grid gap-5 xl:grid-cols-3">
        <SectionCard title="Segurança" accent="#EF4444">
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Forçar Troca de Senha" descricao="Exige nova senha no primeiro login.">
              <Toggle ativo={config.forcarTrocaSenhaPrimeiroAcesso} onChange={(v) => set("forcarTrocaSenhaPrimeiroAcesso", v)} />
            </Linha>
            <Linha titulo="Autenticação em 2 Fatores" descricao="Exige MFA para todos os acessos contábeis.">
              <Toggle ativo={config.autenticacaoDoisFatores} onChange={(v) => set("autenticacaoDoisFatores", v)} />
            </Linha>
            <Linha titulo="Tempo de Sessão" descricao="Minutos até expirar a sessão inativa.">
              <NumberInput decimal={false} value={config.tempoSessaoMinutos} onChange={(n) => set("tempoSessaoMinutos", n)} className={`${selectCls} w-20 text-center`} />
            </Linha>
          </div>
        </SectionCard>

        <SectionCard title="Notificações" accent="#3C82FF">
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Enviar Credenciais" descricao="Envia login e senha temporária ao criar acesso.">
              <Toggle ativo={config.enviarCredenciaisPorEmail} onChange={(v) => set("enviarCredenciaisPorEmail", v)} />
            </Linha>
            <Linha titulo="Alertas de Obrigações" descricao="Avisa sobre obrigações fiscais próximas do vencimento.">
              <Toggle ativo={config.alertasObrigacoes} onChange={(v) => set("alertasObrigacoes", v)} />
            </Linha>
            <Linha titulo="Documentos Pendentes" descricao="Notifica escritórios sobre documentos aguardando envio.">
              <Toggle ativo={config.documentosPendentesNotif} onChange={(v) => set("documentosPendentesNotif", v)} />
            </Linha>
          </div>
        </SectionCard>

        <SectionCard title="Integrações" description="Estrutura preparada para o futuro — ainda não implementadas." accent="#A855F7">
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Receita Federal" descricao="Envio automático de declarações.">
              <div className="flex items-center gap-2"><Clock size={13} className="text-neutral-600" /> <Toggle ativo={config.integracaoReceitaFederal} onChange={() => {}} disabled /></div>
            </Linha>
            <Linha titulo="eSocial" descricao="Integração com eventos trabalhistas.">
              <div className="flex items-center gap-2"><Clock size={13} className="text-neutral-600" /> <Toggle ativo={config.integracaoESocial} onChange={() => {}} disabled /></div>
            </Linha>
            <Linha titulo="Sefaz" descricao="Consulta e emissão de notas fiscais.">
              <div className="flex items-center gap-2"><Clock size={13} className="text-neutral-600" /> <Toggle ativo={config.integracaoSefaz} onChange={() => {}} disabled /></div>
            </Linha>
            <Linha titulo="Prefeituras" descricao="Guias e tributos municipais.">
              <div className="flex items-center gap-2"><Clock size={13} className="text-neutral-600" /> <Toggle ativo={config.integracaoPrefeituras} onChange={() => {}} disabled /></div>
            </Linha>
          </div>
        </SectionCard>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar Configurações"}
        </button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
      </div>
    </div>
  );
};

export default Configuracoes;
