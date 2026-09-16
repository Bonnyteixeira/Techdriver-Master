import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Building2, Phone, Mail, MoreVertical, Eye, Pencil, Power, PowerOff, Lock, Unlock, KeyRound, Send, Trash2, Users, ShieldCheck } from "lucide-react";
import { escritoriosContabeisService, EscritorioContabil } from "../../../../services/contabilidade-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { ContabPageHeader, ContabTopNav, StatTile, StatusEscritorioBadge, StatusAcessoBadge } from "../../components/shared";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../../components/ui/dropdown-menu";

const Escritorios: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";

  const [escritorios, setEscritorios] = useState<EscritorioContabil[]>([]);
  const [loading, setLoading] = useState(true);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const carregar = () => {
    setLoading(true);
    escritoriosContabeisService.list(rede.tenantId).then(setEscritorios).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const executarAcao = async (acao: () => Promise<unknown>, sucesso: string) => {
    try {
      await acao();
      setMensagem(sucesso);
      carregar();
    } catch {
      setMensagem(null);
    }
  };

  const ativar = (e: EscritorioContabil) => executarAcao(() => escritoriosContabeisService.ativar(e.id, autor), `Escritório ${e.nomeFantasia} ativado.`);
  const desativar = (e: EscritorioContabil) => executarAcao(() => escritoriosContabeisService.desativar(e.id, autor), `Escritório ${e.nomeFantasia} desativado.`);
  const bloquear = (e: EscritorioContabil) => executarAcao(() => escritoriosContabeisService.bloquear(e.id, autor), `Acesso de ${e.nomeFantasia} bloqueado.`);
  const desbloquear = (e: EscritorioContabil) => executarAcao(() => escritoriosContabeisService.desbloquear(e.id, autor), `Acesso de ${e.nomeFantasia} desbloqueado.`);
  const reenviarCredenciais = (e: EscritorioContabil) => executarAcao(() => escritoriosContabeisService.reenviarCredenciais(e.id, autor), `Credenciais reenviadas para ${e.nomeFantasia}.`);

  const resetarSenha = async (e: EscritorioContabil) => {
    try {
      const atualizado = await escritoriosContabeisService.resetarSenha(e.id, autor);
      setMensagem(`Senha de ${e.nomeFantasia} redefinida. Senha temporária: ${atualizado?.senhaTemporaria ?? "—"}`);
      carregar();
    } catch {
      setMensagem(null);
    }
  };

  const excluir = async (e: EscritorioContabil) => {
    if (!window.confirm(`Excluir o escritório "${e.nomeFantasia}"? Esta ação não pode ser desfeita.`)) return;
    await escritoriosContabeisService.remove(e.id, autor);
    setMensagem(`Escritório ${e.nomeFantasia} excluído.`);
    carregar();
  };

  const ativos = escritorios.filter((e) => e.status === "ATIVO").length;
  const comAcesso = escritorios.filter((e) => e.possuiAcesso).length;
  const bloqueados = escritorios.filter((e) => e.possuiAcesso && e.statusAcesso === "BLOQUEADO").length;

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader
        title="Escritórios Contábeis"
        subtitle="Cadastro dos escritórios de contabilidade que atendem a Matriz e as Franquias."
        actions={<button onClick={() => navigate("/contabilidade/escritorios/novo")} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Escritório Contábil</button>}
      />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <StatTile icon={<Building2 size={18} />} label="Escritórios Cadastrados" value={loading ? "—" : escritorios.length} accent="#3C82FF" />
        <StatTile icon={<Power size={18} />} label="Ativos" value={loading ? "—" : ativos} accent="#22C55E" />
        <StatTile icon={<Users size={18} />} label="Com Acesso ao Portal" value={loading ? "—" : comAcesso} accent="#A855F7" />
        <StatTile icon={<ShieldCheck size={18} />} label="Bloqueados" value={loading ? "—" : bloqueados} accent="#EF4444" />
      </div>

      {mensagem && <div className="rounded-xl border border-emerald-800/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">{mensagem}</div>}

      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Razão Social</th>
              <th className="px-4 py-3">Nome Fantasia</th>
              <th className="px-4 py-3">CNPJ</th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3">Contato</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Acesso</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : escritorios.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum escritório contábil cadastrado.</td></tr>
            ) : escritorios.map((e) => (
              <tr key={e.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-300">{e.razaoSocial}</td>
                <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 font-semibold text-white"><Building2 size={13} className="text-neutral-500" /> {e.nomeFantasia}</span></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{e.cnpj}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{e.responsavelNome}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">
                  <div className="flex flex-col gap-0.5 text-xs">
                    <span className="flex items-center gap-1.5"><Phone size={11} /> {e.telefoneComercial}</span>
                    <span className="flex items-center gap-1.5"><Mail size={11} /> {e.emailPrincipal}</span>
                  </div>
                </td>
                <td className="px-4 py-2.5 align-middle"><StatusEscritorioBadge status={e.status} /></td>
                <td className="px-4 py-2.5 align-middle">{e.possuiAcesso ? <StatusAcessoBadge status={e.statusAcesso} /> : <span className="text-xs text-neutral-500">Sem acesso</span>}</td>
                <td className="px-4 py-2.5 align-middle">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><MoreVertical size={14} /></button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => navigate(`/contabilidade/escritorios/${e.id}`)}><Eye size={14} /> Visualizar</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate(`/contabilidade/escritorios/${e.id}/editar`)}><Pencil size={14} /> Editar</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {e.status === "ATIVO" ? (
                        <DropdownMenuItem onClick={() => void desativar(e)}><PowerOff size={14} /> Desativar</DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onClick={() => void ativar(e)}><Power size={14} /> Ativar</DropdownMenuItem>
                      )}
                      {e.possuiAcesso && (
                        <>
                          <DropdownMenuSeparator />
                          {e.statusAcesso === "BLOQUEADO" ? (
                            <DropdownMenuItem onClick={() => void desbloquear(e)}><Unlock size={14} /> Desbloquear Acesso</DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => void bloquear(e)}><Lock size={14} /> Bloquear Acesso</DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => void resetarSenha(e)}><KeyRound size={14} /> Resetar Senha</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => void reenviarCredenciais(e)}><Send size={14} /> Reenviar Credenciais</DropdownMenuItem>
                        </>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onClick={() => void excluir(e)}><Trash2 size={14} /> Excluir</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Escritorios;
