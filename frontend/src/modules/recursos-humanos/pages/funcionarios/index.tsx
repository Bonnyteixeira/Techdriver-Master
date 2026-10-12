import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Upload, RefreshCw, Plus, Users, UserCheck, UserMinus, ShieldCheck, Phone, Mail, MoreVertical, Eye, Pencil, Lock, Unlock, KeyRound, Send, Trash2 } from "lucide-react";
import { CardGlow } from "../../../../components/ui/card-glow";
import {
  departamentosService, Departamento,
  funcoesService, Funcao,
  funcionariosService, Funcionario, StatusFuncionario, TipoVinculo,
} from "../../../../services/recursos-humanos-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate, fmtDateTime } from "../../../../lib/utils";
import { RHPageHeader, RHTopNav, SectionCard, StatTile, Avatar, IconAction, Paginacao, usePaginacao, tabelaCls, StatusFuncionarioBadge, StatusAcessoBadge, exportarCsv, importarCsv, lerArquivoTexto } from "../../components/shared";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "../../../../components/ui/dropdown-menu";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const CSV_HEADER = ["Nome", "CPF", "E-mail", "Telefone", "Departamento", "Função", "Cargo", "Matrícula", "Data de Admissão", "Tipo de Vínculo", "Status"];

const STATUS_OPTIONS: StatusFuncionario[] = ["ATIVO", "INATIVO", "AFASTADO"];

const POR_PAGINA = 10;

const Funcionarios: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  const [busca, setBusca] = useState("");
  const [filtroDepartamento, setFiltroDepartamento] = useState("");
  const [filtroFuncao, setFiltroFuncao] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [periodoInicio, setPeriodoInicio] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");

  const { loading, recarregar: carregar } = useCarregamento(() => {
    return Promise.all([
      funcionariosService.list(rede.tenantId),
      departamentosService.list(rede.tenantId),
      funcoesService.list(rede.tenantId),
    ]).then(([f, d, fu]) => { setFuncionarios(f); setDepartamentos(d); setFuncoes(fu); });
  }, [rede.tenantId]);

  const nomeDepartamento = useMemo(() => new Map(departamentos.map((d) => [d.id, d.nome])), [departamentos]);
  const nomeFuncao = useMemo(() => new Map(funcoes.map((f) => [f.id, f.nome])), [funcoes]);

  const filtrados = useMemo(() => funcionarios.filter((f) => {
    if (busca) {
      const q = busca.toLowerCase();
      if (!f.nome.toLowerCase().includes(q) && !f.cpf.includes(busca) && !f.email.toLowerCase().includes(q)) return false;
    }
    if (filtroDepartamento && f.departamentoId !== filtroDepartamento) return false;
    if (filtroFuncao && f.funcaoId !== filtroFuncao) return false;
    if (filtroStatus && f.status !== filtroStatus) return false;
    if (periodoInicio && f.dataAdmissao < periodoInicio) return false;
    if (periodoFim && f.dataAdmissao > periodoFim) return false;
    return true;
  }), [funcionarios, busca, filtroDepartamento, filtroFuncao, filtroStatus, periodoInicio, periodoFim]);

  const pag = usePaginacao(filtrados, POR_PAGINA);

  const resumo = useMemo(() => ({
    ativos: filtrados.filter((f) => f.status === "ATIVO").length,
    afastados: filtrados.filter((f) => f.status === "AFASTADO").length,
    comAcesso: filtrados.filter((f) => f.possuiAcesso).length,
  }), [filtrados]);

  const autor = user?.name ?? "Sistema";

  const executarAcao = async (acao: () => Promise<unknown>, sucesso: string) => {
    try {
      await acao();
      setMensagem({ tipo: "ok", texto: sucesso });
      carregar();
    } catch {
      setMensagem({ tipo: "erro", texto: "Não foi possível concluir a ação." });
    }
  };

  const bloquear = (f: Funcionario) => executarAcao(() => funcionariosService.bloquear(f.id, autor), `Acesso de ${f.nome} bloqueado.`);
  const desbloquear = (f: Funcionario) => executarAcao(() => funcionariosService.desbloquear(f.id, autor), `Acesso de ${f.nome} desbloqueado.`);
  const reenviarCredenciais = (f: Funcionario) => executarAcao(() => funcionariosService.reenviarCredenciais(f.id, autor), `Credenciais reenviadas para ${f.nome}.`);

  const resetarSenha = async (f: Funcionario) => {
    try {
      const atualizado = await funcionariosService.resetarSenha(f.id, autor);
      setMensagem({ tipo: "ok", texto: `Senha de ${f.nome} redefinida. Senha temporária: ${atualizado?.senhaTemporaria ?? "—"}` });
      carregar();
    } catch {
      setMensagem({ tipo: "erro", texto: "Não foi possível redefinir a senha." });
    }
  };

  const excluir = async (f: Funcionario) => {
    if (!window.confirm(`Excluir o funcionário "${f.nome}"? Esta ação não pode ser desfeita.`)) return;
    await executarAcao(() => funcionariosService.remove(f.id, autor), `Funcionário ${f.nome} excluído.`);
  };

  const exportar = () => {
    const rows = filtrados.map((f) => [
      f.nome, f.cpf, f.email, f.telefone ?? "",
      (f.departamentoId && nomeDepartamento.get(f.departamentoId)) ?? "",
      (f.funcaoId && nomeFuncao.get(f.funcaoId)) ?? "",
      f.cargo ?? "", f.matricula, f.dataAdmissao, f.tipoVinculo, f.status,
    ]);
    exportarCsv("funcionarios", CSV_HEADER, rows);
  };

  const importar = async (file: File) => {
    try {
      const texto = await lerArquivoTexto(file);
      const linhas = importarCsv(texto);
      const departamentosPorNome = new Map(departamentos.map((d) => [d.nome.toLowerCase(), d.id]));
      const funcoesPorNome = new Map(funcoes.map((f) => [f.nome.toLowerCase(), f.id]));
      const TIPOS: TipoVinculo[] = ["CLT", "PJ", "TERCEIRIZADO", "ESTAGIO", "TEMPORARIO"];
      let importados = 0;
      for (const linha of linhas) {
        const [nome, cpf, email, telefone, departamentoNome, funcaoNome, cargo, matricula, dataAdmissao, tipoVinculo, status] = linha;
        if (!nome?.trim() || !cpf?.trim() || !email?.trim()) continue;
        await funcionariosService.create({
          tenantId: rede.tenantId ?? "", foto: null, nome: nome.trim(), cpf: cpf.trim(), email: email.trim(),
          telefone: telefone?.trim() || undefined,
          departamentoId: departamentosPorNome.get((departamentoNome ?? "").toLowerCase()) ?? null,
          funcaoId: funcoesPorNome.get((funcaoNome ?? "").toLowerCase()) ?? null,
          cargo: cargo?.trim() || undefined,
          matricula: matricula?.trim() || `IMP-${Date.now().toString(36)}`,
          dataAdmissao: dataAdmissao?.trim() || new Date().toISOString().slice(0, 10),
          tipoVinculo: (TIPOS.includes(tipoVinculo as TipoVinculo) ? tipoVinculo : "CLT") as TipoVinculo,
          status: (STATUS_OPTIONS.includes(status as StatusFuncionario) ? status : "ATIVO") as StatusFuncionario,
          gestorResponsavelId: null, possuiAcesso: false, permissoes: {},
        }, autor);
        importados++;
      }
      setMensagem({ tipo: "ok", texto: `${importados} funcionário(s) importado(s) com sucesso.` });
      carregar();
    } catch {
      setMensagem({ tipo: "erro", texto: "Não foi possível importar o arquivo. Verifique o formato do CSV." });
    }
  };

  return (
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader
        title="Funcionários"
        subtitle="Cadastro de colaboradores da Matriz e das Franquias."
        actions={
          <div className="flex flex-nowrap items-center gap-1.5">
            <button onClick={carregar} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><RefreshCw size={13} /> Atualizar</button>
            <button onClick={exportar} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={13} /> Exportar</button>
            <button onClick={() => fileInputRef.current?.click()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Upload size={13} /> Importar</button>
            <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importar(f); e.target.value = ""; }} />
            <button onClick={() => navigate("/recursos-humanos/funcionarios/novo")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#0055FF] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={14} /> Novo Funcionário</button>
          </div>
        }
      />
      <RHTopNav />
      <RedeVisaoBar />

      {mensagem && (
        <div className={`rounded-xl border px-4 py-2.5 text-sm ${mensagem.tipo === "ok" ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-red-800/40 bg-red-500/10 text-red-300"}`}>
          {mensagem.texto}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<Users size={16} />} label="Exibidos" value={loading ? "—" : filtrados.length} sub={loading ? undefined : `de ${funcionarios.length} cadastrados`} accent="#3C82FF" />
        <StatTile icon={<UserCheck size={16} />} label="Ativos" value={loading ? "—" : resumo.ativos} sub="no filtro atual" accent="#22C55E" />
        <StatTile icon={<UserMinus size={16} />} label="Afastados" value={loading ? "—" : resumo.afastados} sub="no filtro atual" accent="#F59E0B" />
        <StatTile icon={<ShieldCheck size={16} />} label="Com Acesso" value={loading ? "—" : resumo.comAcesso} sub="login na plataforma" accent="#A855F7" />
      </div>

      <div className="relative flex flex-nowrap items-end gap-2 overflow-x-auto overflow-y-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3">
        <CardGlow accent="#3C82FF" />
        <div className="w-48 relative shrink-0 space-y-1.5">
          <label className="block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">Nome, CPF ou E-mail</label>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
        </div>
        <div className="w-36 relative shrink-0 space-y-1.5">
          <label className="block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">Departamento</label>
          <select value={filtroDepartamento} onChange={(e) => setFiltroDepartamento(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
        </div>
        <div className="w-36 relative shrink-0 space-y-1.5">
          <label className="block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">Função</label>
          <select value={filtroFuncao} onChange={(e) => setFiltroFuncao(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {funcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </div>
        <div className="w-28 relative shrink-0 space-y-1.5">
          <label className="block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            <option value="ATIVO">Ativo</option>
            <option value="INATIVO">Inativo</option>
            <option value="AFASTADO">Afastado</option>
          </select>
        </div>
        <div className="w-36 relative shrink-0 space-y-1.5">
          <label className="block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">Admissão de</label>
          <input type="date" value={periodoInicio} onChange={(e) => setPeriodoInicio(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
        </div>
        <div className="w-36 relative shrink-0 space-y-1.5">
          <label className="block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">até</label>
          <input type="date" value={periodoFim} onChange={(e) => setPeriodoFim(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
        </div>
      </div>

      <SectionCard flush title="Colaboradores" description={`${fmtDate(new Date())} · ${filtrados.length} funcionário(s) exibido(s)`} accent="#3C82FF" secondary="#A855F7" icon={<Users size={16} />}>
      <div className={tabelaCls.wrap}>
        <table className={tabelaCls.table}>
          <thead className={tabelaCls.thead}>
            <tr>
              <th className="px-4 py-3">Funcionário</th>
              <th className="px-4 py-3">Função</th>
              <th className="px-4 py-3">Departamento</th>
              <th className="px-4 py-3">Contato</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Último Acesso</th>
              <th className="px-4 py-3">Status de Acesso</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center"><span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-neutral-700 border-t-[#3C82FF]" /></td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum funcionário cadastrado.</td></tr>
            ) : pag.itens.map((f) => (
              <tr key={f.id} className={tabelaCls.tr}>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex items-center gap-2.5">
                    <Avatar nome={f.nome} foto={f.foto} />
                    <span className="font-semibold text-white">{f.nome}</span>
                  </div>
                </td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{(f.funcaoId && nomeFuncao.get(f.funcaoId)) ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{(f.departamentoId && nomeDepartamento.get(f.departamentoId)) ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">
                  <div className="flex flex-col gap-0.5 text-xs">
                    <span className="flex items-center gap-1.5"><Phone size={11} /> {f.telefone || "—"}</span>
                    <span className="flex items-center gap-1.5"><Mail size={11} /> {f.email}</span>
                  </div>
                </td>
                <td className="px-4 py-2.5 align-middle"><StatusFuncionarioBadge status={f.status} /></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{f.ultimoAcesso ? fmtDateTime(f.ultimoAcesso) : "—"}</td>
                <td className="px-4 py-2.5 align-middle">{f.possuiAcesso ? <StatusAcessoBadge status={f.statusAcesso} /> : <span className="text-xs text-neutral-500">Sem acesso</span>}</td>
                <td className="px-4 py-2.5 align-middle">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <IconAction title="Ações"><MoreVertical size={14} /></IconAction>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => navigate(`/recursos-humanos/funcionarios/${f.id}`)}><Eye size={14} /> Visualizar</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate(`/recursos-humanos/funcionarios/${f.id}/editar`)}><Pencil size={14} /> Editar</DropdownMenuItem>
                      {f.possuiAcesso && (
                        <>
                          <DropdownMenuSeparator />
                          {f.statusAcesso === "BLOQUEADO" ? (
                            <DropdownMenuItem onClick={() => void desbloquear(f)}><Unlock size={14} /> Desbloquear</DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => void bloquear(f)}><Lock size={14} /> Bloquear</DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => void resetarSenha(f)}><KeyRound size={14} /> Resetar Senha</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => void reenviarCredenciais(f)}><Send size={14} /> Reenviar Credenciais</DropdownMenuItem>
                        </>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onClick={() => void excluir(f)}><Trash2 size={14} /> Excluir</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && <Paginacao pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="funcionário(s)" />}
      </SectionCard>
    </div>
  );
};

export default Funcionarios;
