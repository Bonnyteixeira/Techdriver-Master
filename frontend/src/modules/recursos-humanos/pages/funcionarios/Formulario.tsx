import React, { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, ClipboardCopy, Pencil, KeyRound } from "lucide-react";
import {
  departamentosService, Departamento,
  funcoesService, Funcao,
  funcionariosService, Funcionario,
  clonarPermissoes, contarPermissoesAtivas,
} from "../../../../services/recursos-humanos-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard, BarraProgresso } from "../../components/shared";
import AvisoFranquiaObrigatoria from "../../../../components/AvisoFranquiaObrigatoria";
import { useTenantObrigatorio } from "../../../../hooks/useTenantObrigatorio";
import PermissoesTree from "../../components/PermissoesTree";
import { FormState, FORM_VAZIO } from "./types";
import DadosPessoaisCard from "./DadosPessoaisCard";
import DadosProfissionaisCard from "./DadosProfissionaisCard";
import AcessoSistemaCard from "./AcessoSistemaCard";
import FuncaoCargoCard from "./FuncaoCargoCard";
import { useCarregamento } from "../../../../hooks/useCarregamento";

interface Props {
  modo: "novo" | "editar" | "visualizar";
}

function gerarMatricula(funcionarios: Funcionario[]): string {
  const ano = new Date().getFullYear();
  return `RH${ano}${String(funcionarios.length + 1).padStart(4, "0")}`;
}

function funcionarioParaForm(f: Funcionario): FormState {
  return {
    foto: f.foto ?? null,
    nome: f.nome, cpf: f.cpf, rg: f.rg ?? "", dataNascimento: f.dataNascimento ?? "", sexo: f.sexo ?? "", estadoCivil: f.estadoCivil ?? "",
    telefone: f.telefone ?? "", celular: f.celular ?? "", whatsapp: f.whatsapp ?? "", email: f.email,
    cep: f.cep ?? "", rua: f.rua ?? "", numero: f.numero ?? "", complemento: f.complemento ?? "", bairro: f.bairro ?? "", cidade: f.cidade ?? "", estado: f.estado ?? "",
    matricula: f.matricula, dataAdmissao: f.dataAdmissao, departamentoId: f.departamentoId ?? "", funcaoId: f.funcaoId ?? "", cargo: f.cargo ?? "",
    gestorResponsavelId: f.gestorResponsavelId ?? "", tipoVinculo: f.tipoVinculo, status: f.status,
    possuiAcesso: f.possuiAcesso, emailAcesso: f.emailAcesso ?? "", login: f.login ?? "", perfilAcesso: f.perfilAcesso ?? "", senhaModo: "AUTO", senhaManual: "",
    permissoes: f.permissoes,
  };
}

const Formulario: React.FC<Props> = ({ modo }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { user } = useAuth();
  const { precisaFranquia, exigirFranquia } = useTenantObrigatorio();
  const autor = user?.name ?? "Sistema";
  const readOnly = modo === "visualizar";

  const [form, setForm] = useState<FormState>(FORM_VAZIO);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [funcionarioAtual, setFuncionarioAtual] = useState<Funcionario | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiarUsuarioId, setCopiarUsuarioId] = useState("");
  const [copiarFuncaoId, setCopiarFuncaoId] = useState("");
  const [credenciais, setCredenciais] = useState<{ nome: string; login: string; senha: string } | null>(null);

  const { loading } = useCarregamento(() => {
    return Promise.all([
      departamentosService.list(rede.tenantId),
      funcoesService.list(rede.tenantId),
      funcionariosService.list(rede.tenantId),
      modo !== "novo" && id ? funcionariosService.get(id) : Promise.resolve(null),
    ]).then(([d, fu, func, atual]) => {
      setDepartamentos(d);
      setFuncoes(fu);
      setFuncionarios(func);
      setFuncionarioAtual(atual);
      if (atual) setForm(funcionarioParaForm(atual));
      else setForm({ ...FORM_VAZIO, matricula: gerarMatricula(func) });
    });
  }, [rede.tenantId, id, modo]);

  const carregarPermissoesPadrao = () => {
    const funcao = funcoes.find((f) => f.id === form.funcaoId);
    if (!funcao) return;
    setForm((f) => ({ ...f, permissoes: clonarPermissoes(funcao.permissoesPadrao) }));
  };

  const copiarDeUsuario = () => {
    const origem = funcionarios.find((f) => f.id === copiarUsuarioId);
    if (!origem) return;
    setForm((f) => ({ ...f, permissoes: clonarPermissoes(origem.permissoes) }));
  };

  const copiarDeFuncao = () => {
    const origem = funcoes.find((f) => f.id === copiarFuncaoId);
    if (!origem) return;
    setForm((f) => ({ ...f, permissoes: clonarPermissoes(origem.permissoesPadrao) }));
  };

  const contagemPermissoes = useMemo(() => contarPermissoesAtivas(form.permissoes), [form.permissoes]);

  const validar = (): string | null => {
    if (!form.nome.trim()) return "Informe o nome completo.";
    if (!form.cpf.trim()) return "Informe o CPF.";
    if (!form.telefone.trim()) return "Informe o telefone.";
    if (!form.email.trim()) return "Informe o e-mail.";
    if (!form.matricula.trim()) return "Informe a matrícula.";
    if (!form.dataAdmissao) return "Informe a data de admissão.";
    if (!form.departamentoId) return "Selecione o departamento.";
    if (!form.funcaoId) return "Selecione a função.";
    if (form.possuiAcesso) {
      if (!form.emailAcesso.trim()) return "Informe o e-mail de acesso.";
      if (!form.login.trim()) return "Informe o login.";
      if (!form.perfilAcesso) return "Selecione o perfil de acesso.";
      if (form.senhaModo === "MANUAL" && !form.senhaManual.trim()) return "Informe a senha manual ou selecione geração automática.";
    }
    return null;
  };

  const salvar = async () => {
    if (modo !== "editar" && !exigirFranquia()) return;
    const erroValidacao = validar();
    if (erroValidacao) { setErro(erroValidacao); return; }
    setErro(null);
    setSalvando(true);
    try {
      const payload = {
        tenantId: (funcionarioAtual?.tenantId ?? rede.tenantId) ?? "",
        foto: form.foto,
        nome: form.nome.trim(), cpf: form.cpf.trim(), rg: form.rg.trim() || undefined,
        dataNascimento: form.dataNascimento || null, sexo: form.sexo || null, estadoCivil: form.estadoCivil || null,
        telefone: form.telefone.trim(), celular: form.celular.trim() || undefined, whatsapp: form.whatsapp.trim() || undefined, email: form.email.trim(),
        cep: form.cep.trim() || undefined, rua: form.rua.trim() || undefined, numero: form.numero.trim() || undefined,
        complemento: form.complemento.trim() || undefined, bairro: form.bairro.trim() || undefined, cidade: form.cidade.trim() || undefined, estado: form.estado.trim() || undefined,
        matricula: form.matricula.trim(), dataAdmissao: form.dataAdmissao, departamentoId: form.departamentoId || null, funcaoId: form.funcaoId || null,
        cargo: form.cargo.trim() || undefined, gestorResponsavelId: form.gestorResponsavelId || null, tipoVinculo: form.tipoVinculo, status: form.status,
        possuiAcesso: form.possuiAcesso, emailAcesso: form.possuiAcesso ? form.emailAcesso.trim() : undefined,
        login: form.possuiAcesso ? form.login.trim() : undefined, perfilAcesso: form.possuiAcesso ? form.perfilAcesso : null,
        permissoes: form.permissoes,
      };

      if (modo === "editar" && id) {
        await funcionariosService.update(id, payload, autor);
        navigate("/recursos-humanos/funcionarios");
      } else {
        const senhaManual = form.possuiAcesso && form.senhaModo === "MANUAL" ? form.senhaManual.trim() : undefined;
        const criado = await funcionariosService.create({ ...payload, senhaManual }, autor);
        if (form.possuiAcesso) {
          setCredenciais({ nome: criado.nome, login: criado.login ?? "", senha: senhaManual || criado.senhaTemporaria || "" });
        } else {
          navigate("/recursos-humanos/funcionarios");
        }
      }
    } catch {
      setErro("Não foi possível salvar o funcionário. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-8 p-6 text-white">
        <RHPageHeader title="Funcionários" back />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  if (credenciais) {
    return (
      <div className="space-y-8 p-6 text-white">
        <RHPageHeader title="Bem-vindo à Plataforma TechDriver" subtitle="Credenciais geradas — simulação do e-mail enviado ao colaborador." />
        <SectionCard title="Convite Enviado" description={`Um e-mail de boas-vindas foi enviado para ${form.emailAcesso}.`} accent="#22C55E" secondary="#3C82FF" icon={<CheckCircle2 size={16} />}>
          <div className="space-y-2.5 rounded-lg border border-neutral-800 bg-neutral-950/60 p-4 text-sm">
            <p><span className="text-neutral-500">Nome:</span> <span className="font-semibold text-white">{credenciais.nome}</span></p>
            <p><span className="text-neutral-500">Login:</span> <span className="font-semibold text-white">{credenciais.login}</span></p>
            <p className="flex items-center gap-2"><span className="text-neutral-500">Senha Temporária:</span> <span className="font-mono font-semibold text-[#3C82FF]">{credenciais.senha}</span></p>
            <p><span className="text-neutral-500">Link de Acesso:</span> <span className="font-semibold text-white">app.techdriver.com.br/login</span></p>
          </div>
          <div className="mt-3.5 flex items-start gap-2.5 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-300">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
            <p>A troca de senha será obrigatória no primeiro login. O funcionário foi cadastrado com sucesso.</p>
          </div>
          <button onClick={() => navigate("/recursos-humanos/funcionarios")} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <ClipboardCopy size={15} /> Concluir e Voltar à Listagem
          </button>
        </SectionCard>
      </div>
    );
  }

  const titulo = modo === "novo" ? "Novo Funcionário" : modo === "editar" ? "Editar Funcionário" : (funcionarioAtual?.nome ?? "Funcionário");

  return (
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader
        title={titulo}
        subtitle={modo === "visualizar" ? "Visualização somente leitura." : "Preencha os dados do colaborador."}
        back
        actions={readOnly && funcionarioAtual ? (
          <button onClick={() => navigate(`/recursos-humanos/funcionarios/${funcionarioAtual.id}/editar`)} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <Pencil size={15} /> Editar
          </button>
        ) : undefined}
      />
      <RHTopNav />

      {precisaFranquia && modo !== "editar" && <AvisoFranquiaObrigatoria />}

      {erro && <div className="rounded-xl border border-red-800/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">{erro}</div>}

      <div className="space-y-6">
        <DadosPessoaisCard form={form} setForm={setForm} readOnly={readOnly} />
        <DadosProfissionaisCard form={form} setForm={setForm} departamentos={departamentos} funcoes={funcoes} funcionarios={funcionarios} funcionarioAtualId={funcionarioAtual?.id} readOnly={readOnly} />
        <AcessoSistemaCard form={form} setForm={setForm} statusAcessoAtual={funcionarioAtual?.statusAcesso} readOnly={readOnly} />
        <FuncaoCargoCard form={form} departamentos={departamentos} funcoes={funcoes} onCarregarPermissoesPadrao={carregarPermissoesPadrao} readOnly={readOnly} />

        <SectionCard title="Permissões do Sistema" description={`${contagemPermissoes.ativas} de ${contagemPermissoes.total} permissões concedidas.`} accent="#EC4899" secondary="#A855F7" icon={<KeyRound size={16} />}>
          <BarraProgresso valor={contagemPermissoes.ativas} max={contagemPermissoes.total} cor="#EC4899" className="mb-3.5" />
          {!readOnly && (
            <div className="mb-3.5 flex flex-wrap items-end gap-2.5 rounded-lg border border-neutral-800 bg-neutral-950/60 p-3">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Copiar de Usuário Existente</label>
                <select value={copiarUsuarioId} onChange={(e) => setCopiarUsuarioId(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione</option>
                  {funcionarios.filter((f) => f.id !== funcionarioAtual?.id).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
              <button type="button" onClick={copiarDeUsuario} disabled={!copiarUsuarioId} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50">Aplicar</button>

              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Copiar de Perfil Existente</label>
                <select value={copiarFuncaoId} onChange={(e) => setCopiarFuncaoId(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione</option>
                  {funcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
              <button type="button" onClick={copiarDeFuncao} disabled={!copiarFuncaoId} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700 disabled:opacity-50">Aplicar</button>
            </div>
          )}
          <PermissoesTree value={form.permissoes} onChange={(p) => setForm((f) => ({ ...f, permissoes: p }))} readOnly={readOnly} />
        </SectionCard>

        {!readOnly && (
          <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 shadow-[0_-12px_30px_-20px_#3C82FF] backdrop-blur">
            <button type="button" onClick={() => navigate("/recursos-humanos/funcionarios")} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900">Cancelar</button>
            <button type="button" onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Formulario;
