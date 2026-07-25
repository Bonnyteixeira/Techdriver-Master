import React, { useEffect, useMemo, useState } from "react";
import { Lock, Unlock, KeyRound, Send, UserCheck, UserX, History } from "lucide-react";
import { funcionariosService, Funcionario, PERFIS_ACESSO } from "../../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { RHPageHeader, RHTopNav, SectionCard, StatTile, StatusAcessoBadge } from "../../components/shared";

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

const ControleAcessos: React.FC = () => {
  const rede = useRedeVisao();
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [loading, setLoading] = useState(true);
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const carregar = () => {
    setLoading(true);
    funcionariosService.list(rede.tenantId).then(setFuncionarios).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const comAcesso = useMemo(() => funcionarios.filter((f) => f.possuiAcesso), [funcionarios]);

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
    <div className="space-y-4 p-6 text-white">
      <RHPageHeader title="Controle de Acessos" subtitle="Usuários reais com login na plataforma, criados a partir do cadastro de funcionários." />
      <RHTopNav />
      <RedeVisaoBar />

      {mensagem && <div className="rounded-xl border border-emerald-800/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">{mensagem}</div>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<UserCheck size={18} />} label="Acessos Ativos" value={loading ? "—" : ativos} accent="text-emerald-400" />
        <StatTile icon={<UserX size={18} />} label="Bloqueados" value={loading ? "—" : bloqueados} accent="text-red-400" />
        <StatTile icon={<KeyRound size={18} />} label="Convite/1º Acesso Pendente" value={loading ? "—" : pendentes} accent="text-amber-400" />
        <StatTile icon={<History size={18} />} label="Acessos Hoje" value={loading ? "—" : acessosHoje} accent="text-[#3C82FF]" />
      </div>

      <SectionCard title="Usuários com Acesso ao Sistema" className="!p-0">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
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
              ) : comAcesso.map((f) => (
                <tr key={f.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-semibold text-white">{f.nome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{f.emailAcesso || "—"}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{nomePerfil(f.perfilAcesso)}</td>
                  <td className="px-4 py-2.5"><StatusAcessoBadge status={f.statusAcesso} /></td>
                  <td className="px-4 py-2.5 text-neutral-400">{f.ultimoAcesso ? fmtDateTime(f.ultimoAcesso) : "Nunca acessou"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1.5">
                      {f.statusAcesso === "BLOQUEADO" ? (
                        <button
                          title="Desbloquear"
                          disabled={processandoId === f.id}
                          onClick={() => void executar(f.id, () => funcionariosService.desbloquear(f.id), `Acesso de ${f.nome} desbloqueado.`)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-emerald-500 hover:text-white disabled:opacity-50"
                        ><Unlock size={14} /></button>
                      ) : (
                        <button
                          title="Bloquear"
                          disabled={processandoId === f.id}
                          onClick={() => void executar(f.id, () => funcionariosService.bloquear(f.id), `Acesso de ${f.nome} bloqueado.`)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white disabled:opacity-50"
                        ><Lock size={14} /></button>
                      )}
                      <button
                        title="Resetar Senha"
                        disabled={processandoId === f.id}
                        onClick={() => void executar(f.id, () => funcionariosService.resetarSenha(f.id), `Nova senha temporária enviada para ${f.nome}.`)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white disabled:opacity-50"
                      ><KeyRound size={14} /></button>
                      <button
                        title="Reenviar Credenciais"
                        disabled={processandoId === f.id}
                        onClick={() => void executar(f.id, () => funcionariosService.reenviarCredenciais(f.id), `Credenciais reenviadas para ${f.nome}.`)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white disabled:opacity-50"
                      ><Send size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default ControleAcessos;
