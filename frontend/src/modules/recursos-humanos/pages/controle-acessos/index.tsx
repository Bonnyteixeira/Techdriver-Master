import React, { useMemo, useState } from "react";
import { Lock, Unlock, KeyRound, Send, UserCheck, UserX, History, ShieldCheck } from "lucide-react";
import { funcionariosService, Funcionario, PERFIS_ACESSO } from "../../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { RHPageHeader, RHTopNav, SectionCard, StatTile, StatusAcessoBadge, Avatar, IconAction, tabelaCls, Paginacao, usePaginacao } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

const ControleAcessos: React.FC = () => {
  const rede = useRedeVisao();
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const { loading, recarregar: carregar } = useCarregamento(() => {
    return funcionariosService.list(rede.tenantId).then(setFuncionarios);
  }, [rede.tenantId]);

  const comAcesso = useMemo(() => funcionarios.filter((f) => f.possuiAcesso), [funcionarios]);
  const pag = usePaginacao(comAcesso, 10);

  const ativos = comAcesso.filter((f) => f.statusAcesso === "ATIVO").length;
  const bloqueados = comAcesso.filter((f) => f.statusAcesso === "BLOQUEADO").length;
  const pendentes = comAcesso.filter((f) => f.statusAcesso === "CONVITE_ENVIADO" || f.statusAcesso === "AGUARDANDO_PRIMEIRO_ACESSO").length;
  const acessosHoje = comAcesso.filter((f) => f.ultimoAcesso && isHoje(f.ultimoAcesso)).length;

  const nomePerfil = (key?: string | null) => PERFIS_ACESSO.find((p) => p.key === key)?.label ?? key ?? "—";

  const executar = async (id: string, acao: () => Promise<Funcionario | null>, sucesso: string) => {
    setProcessandoId(id);
    await acao();
    setMensagem(sucesso);
    await new Promise((r) => setTimeout(r, 0));
    carregar();
    setProcessandoId(null);
    setTimeout(() => setMensagem(null), 3000);
  };

  return (
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader title="Controle de Acessos" subtitle="Usuários reais com login na plataforma, criados a partir do cadastro de funcionários." />
      <RHTopNav />
      <RedeVisaoBar />

      {mensagem && <div className="rounded-xl border border-emerald-800/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300 shadow-[0_0_18px_-8px_#22C55E]">{mensagem}</div>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<UserCheck size={16} />} label="Acessos Ativos" value={loading ? "—" : ativos} accent="#22C55E" />
        <StatTile icon={<UserX size={16} />} label="Bloqueados" value={loading ? "—" : bloqueados} accent="#EF4444" />
        <StatTile icon={<KeyRound size={16} />} label="Convite/1º Acesso Pendente" value={loading ? "—" : pendentes} accent="#F59E0B" />
        <StatTile icon={<History size={16} />} label="Acessos Hoje" value={loading ? "—" : acessosHoje} accent="#3C82FF" />
      </div>

      <SectionCard flush title="Usuários com Acesso ao Sistema" description={loading ? undefined : `${comAcesso.length} usuário(s) com login na plataforma`} accent="#22C55E" secondary="#3C82FF" icon={<ShieldCheck size={16} />}>
        <div className={tabelaCls.wrap}>
          <table className={tabelaCls.table}>
            <thead className={tabelaCls.thead}>
              <tr>
                <th className="px-4 py-2.5">Funcionário</th>
                <th className="px-4 py-2.5">E-mail de Acesso</th>
                <th className="px-4 py-2.5">Perfil</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Último Acesso</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : comAcesso.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-400">Nenhum usuário com acesso ao sistema.</td></tr>
              ) : pag.itens.map((f) => (
                <tr key={f.id} className={tabelaCls.tr}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5"><Avatar nome={f.nome} foto={f.foto} size={28} /><span className="font-semibold text-white">{f.nome}</span></div>
                  </td>
                  <td className="px-4 py-2.5 text-neutral-400">{f.emailAcesso || "—"}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{nomePerfil(f.perfilAcesso)}</td>
                  <td className="px-4 py-2.5"><StatusAcessoBadge status={f.statusAcesso} /></td>
                  <td className="px-4 py-2.5 text-neutral-400">{f.ultimoAcesso ? fmtDateTime(f.ultimoAcesso) : "Nunca acessou"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1.5">
                      {f.statusAcesso === "BLOQUEADO" ? (
                        <IconAction
                          title="Desbloquear"
                          tone="green"
                          disabled={processandoId === f.id}
                          onClick={() => void executar(f.id, () => funcionariosService.desbloquear(f.id), `Acesso de ${f.nome} desbloqueado.`)}
                        ><Unlock size={14} /></IconAction>
                      ) : (
                        <IconAction
                          title="Bloquear"
                          tone="red"
                          disabled={processandoId === f.id}
                          onClick={() => void executar(f.id, () => funcionariosService.bloquear(f.id), `Acesso de ${f.nome} bloqueado.`)}
                        ><Lock size={14} /></IconAction>
                      )}
                      <IconAction
                        title="Resetar Senha"
                        disabled={processandoId === f.id}
                        onClick={() => void executar(f.id, () => funcionariosService.resetarSenha(f.id), `Nova senha temporária enviada para ${f.nome}.`)}
                      ><KeyRound size={14} /></IconAction>
                      <IconAction
                        title="Reenviar Credenciais"
                        disabled={processandoId === f.id}
                        onClick={() => void executar(f.id, () => funcionariosService.reenviarCredenciais(f.id), `Credenciais reenviadas para ${f.nome}.`)}
                      ><Send size={14} /></IconAction>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && <Paginacao pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="usuário(s)" />}
      </SectionCard>
    </div>
  );
};

export default ControleAcessos;
