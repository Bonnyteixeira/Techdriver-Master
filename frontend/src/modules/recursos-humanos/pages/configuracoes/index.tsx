import React, { useEffect, useState } from "react";
import { CheckCircle2, Lock, Users, Bell } from "lucide-react";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesRHService, ConfiguracoesRH } from "../../../../services/recursos-humanos-mock.service";
import { RHPageHeader, RHTopNav, SectionCard } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const Toggle: React.FC<{ ativo: boolean; onChange: (v: boolean) => void }> = ({ ativo, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!ativo)}
    className={`relative h-6 w-12 shrink-0 rounded-full border transition-all ${ativo ? "border-[#0047DD] bg-[#0055FF] shadow-[0_0_12px_-2px_#3C82FF]" : "border-neutral-600 bg-neutral-700"}`}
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
  const rede = useRedeVisao();
  const [config, setConfig] = useState<ConfiguracoesRH | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { configuracoesRHService.get(rede.tenantId).then(setConfig); }, [rede.tenantId]);

  const set = <K extends keyof ConfiguracoesRH>(key: K, value: ConfiguracoesRH[K]) => {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
  };

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    await configuracoesRHService.update(config, rede.tenantId);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  if (!config) {
    return (
      <div className="space-y-8 p-6 text-white">
        <RHPageHeader title="Configurações" />
        <RHTopNav />
        <RedeVisaoBar />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader title="Configurações" subtitle="Políticas de segurança, usuários e notificações do módulo — com efeito real no login (MFA, tempo de sessão, senha, bloqueio) desta operação." />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <SectionCard title="Segurança" description="Senha, MFA e sessão." accent="#EF4444" secondary="#3C82FF" icon={<Lock size={16} />}>
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Forçar Troca de Senha" descricao="Exige nova senha no primeiro login.">
              <Toggle ativo={config.forcarTrocaSenhaPrimeiroAcesso} onChange={(v) => set("forcarTrocaSenhaPrimeiroAcesso", v)} />
            </Linha>
            <Linha titulo="Autenticação em 2 Fatores" descricao="Exige MFA para todos os acessos.">
              <Toggle ativo={config.autenticacaoDoisFatores} onChange={(v) => set("autenticacaoDoisFatores", v)} />
            </Linha>
            <Linha titulo="Tempo de Sessão" descricao="Minutos até expirar a sessão inativa.">
              <NumberInput decimal={false} value={config.tempoSessaoMinutos} onChange={(n) => set("tempoSessaoMinutos", n)} className={`${selectCls} w-20 text-center`} />
            </Linha>
            <Linha titulo="Política de Senhas" descricao="Nível de complexidade exigido.">
              <select value={config.politicaSenha} onChange={(e) => set("politicaSenha", e.target.value as ConfiguracoesRH["politicaSenha"])} className={selectCls}>
                <option value="SIMPLES">Simples</option>
                <option value="MEDIA">Média</option>
                <option value="FORTE">Forte</option>
              </select>
            </Linha>
          </div>
        </SectionCard>

        <SectionCard title="Usuários" description="Logins simultâneos e bloqueio." accent="#A855F7" secondary="#3C82FF" icon={<Users size={16} />}>
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Permitir Múltiplos Logins" descricao="Mesmo usuário logado em vários dispositivos.">
              <Toggle ativo={config.permitirMultiplosLogins} onChange={(v) => set("permitirMultiplosLogins", v)} />
            </Linha>
            <Linha titulo="Bloqueio Automático" descricao="Bloqueia após exceder tentativas de login.">
              <Toggle ativo={config.bloqueioAutomatico} onChange={(v) => set("bloqueioAutomatico", v)} />
            </Linha>
            <Linha titulo="Tentativas de Login" descricao="Máximo de tentativas antes do bloqueio.">
              <NumberInput decimal={false} value={config.tentativasLogin} onChange={(n) => set("tentativasLogin", n)} className={`${selectCls} w-20 text-center`} />
            </Linha>
          </div>
        </SectionCard>

        <SectionCard title="Notificações" description="Avisos automáticos por e-mail." accent="#F59E0B" secondary="#22C55E" icon={<Bell size={16} />}>
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Enviar Credenciais por E-mail" descricao="Envia login e senha temporária ao criar acesso.">
              <Toggle ativo={config.enviarCredenciaisPorEmail} onChange={(v) => set("enviarCredenciaisPorEmail", v)} />
            </Linha>
            <Linha titulo="Notificar Bloqueios" descricao="Avisa administradores sobre bloqueios de acesso.">
              <Toggle ativo={config.notificarBloqueios} onChange={(v) => set("notificarBloqueios", v)} />
            </Linha>
            <Linha titulo="Notificar Alterações de Permissões" descricao="Avisa administradores sobre mudanças de permissões.">
              <Toggle ativo={config.notificarAlteracoesPermissoes} onChange={(v) => set("notificarAlteracoesPermissoes", v)} />
            </Linha>
          </div>
        </SectionCard>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_18px_-6px_#3C82FF] transition hover:bg-[#1A6BFF] disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar Configurações"}
        </button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
      </div>
    </div>
  );
};

export default Configuracoes;
