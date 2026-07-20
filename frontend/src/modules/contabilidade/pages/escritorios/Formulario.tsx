import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, ClipboardCopy, Pencil } from "lucide-react";
import {
  escritoriosContabeisService, EscritorioContabil,
} from "../../../../services/contabilidade-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { ContabPageHeader, ContabTopNav, SectionCard } from "../../components/shared";
import PermissoesTree from "../../../recursos-humanos/components/PermissoesTree";
import { FormState, FORM_VAZIO } from "./types";
import DadosEmpresaCard from "./DadosEmpresaCard";
import ResponsavelTecnicoCard from "./ResponsavelTecnicoCard";
import AcessoSistemaCard from "./AcessoSistemaCard";
import { contarPermissoesAtivas } from "../../../../services/recursos-humanos-mock.service";

interface Props {
  modo: "novo" | "editar" | "visualizar";
}

function escritorioParaForm(e: EscritorioContabil): FormState {
  return {
    razaoSocial: e.razaoSocial, nomeFantasia: e.nomeFantasia, cnpj: e.cnpj,
    inscricaoEstadual: e.inscricaoEstadual ?? "", inscricaoMunicipal: e.inscricaoMunicipal ?? "", dataFundacao: e.dataFundacao ?? "",
    telefoneComercial: e.telefoneComercial, whatsapp: e.whatsapp, emailPrincipal: e.emailPrincipal,
    cep: e.cep ?? "", logradouro: e.logradouro, numero: e.numero, complemento: e.complemento ?? "", bairro: e.bairro, cidade: e.cidade, estado: e.estado,
    responsavelNome: e.responsavelNome, responsavelCpf: e.responsavelCpf, responsavelCrc: e.responsavelCrc,
    responsavelTelefone: e.responsavelTelefone, responsavelWhatsapp: e.responsavelWhatsapp, responsavelEmail: e.responsavelEmail,
    franquiasVinculadas: e.franquiasVinculadas,
    possuiAcesso: e.possuiAcesso, emailAcesso: e.emailAcesso ?? "", login: e.login ?? "", perfilAcesso: e.perfilAcesso ?? "", senhaModo: "AUTO", senhaManual: "",
    permissoes: e.permissoes, status: e.status,
  };
}

const Formulario: React.FC<Props> = ({ modo }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";
  const readOnly = modo === "visualizar";

  const [form, setForm] = useState<FormState>(FORM_VAZIO);
  const [escritorioAtual, setEscritorioAtual] = useState<EscritorioContabil | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [credenciais, setCredenciais] = useState<{ nome: string; login: string; senha: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    (modo !== "novo" && id ? escritoriosContabeisService.get(id) : Promise.resolve(null)).then((atual) => {
      setEscritorioAtual(atual);
      if (atual) setForm(escritorioParaForm(atual));
      else setForm(FORM_VAZIO);
    }).finally(() => setLoading(false));
  }, [id, modo]);

  const contagemPermissoes = contarPermissoesAtivas(form.permissoes);

  const toggleFranquia = (tenantId: string) => {
    setForm((f) => ({
      ...f,
      franquiasVinculadas: f.franquiasVinculadas.includes(tenantId)
        ? f.franquiasVinculadas.filter((t) => t !== tenantId)
        : [...f.franquiasVinculadas, tenantId],
    }));
  };

  const validar = (): string | null => {
    if (!form.razaoSocial.trim()) return "Informe a razão social.";
    if (!form.nomeFantasia.trim()) return "Informe o nome fantasia.";
    if (!form.cnpj.trim()) return "Informe o CNPJ.";
    if (!form.telefoneComercial.trim()) return "Informe o telefone comercial.";
    if (!form.whatsapp.trim()) return "Informe o WhatsApp.";
    if (!form.emailPrincipal.trim()) return "Informe o e-mail principal.";
    if (!form.logradouro.trim() || !form.numero.trim() || !form.bairro.trim() || !form.cidade.trim() || !form.estado.trim()) return "Preencha o endereço completo.";
    if (!form.responsavelNome.trim() || !form.responsavelCpf.trim() || !form.responsavelCrc.trim()) return "Preencha os dados do responsável técnico.";
    if (form.possuiAcesso) {
      if (!form.emailAcesso.trim()) return "Informe o e-mail de acesso.";
      if (!form.login.trim()) return "Informe o login.";
      if (!form.perfilAcesso) return "Selecione o perfil de acesso.";
      if (form.senhaModo === "MANUAL" && !form.senhaManual.trim()) return "Informe a senha manual ou selecione geração automática.";
    }
    return null;
  };

  const salvar = async () => {
    const erroValidacao = validar();
    if (erroValidacao) { setErro(erroValidacao); return; }
    setErro(null);
    setSalvando(true);
    try {
      const payload = {
        tenantId: (escritorioAtual?.tenantId ?? rede.tenantId) ?? "",
        franquiasVinculadas: form.franquiasVinculadas,
        razaoSocial: form.razaoSocial.trim(), nomeFantasia: form.nomeFantasia.trim(), cnpj: form.cnpj.trim(),
        inscricaoEstadual: form.inscricaoEstadual.trim() || undefined, inscricaoMunicipal: form.inscricaoMunicipal.trim() || undefined,
        dataFundacao: form.dataFundacao || null,
        telefoneComercial: form.telefoneComercial.trim(), whatsapp: form.whatsapp.trim(), emailPrincipal: form.emailPrincipal.trim(),
        cep: form.cep.trim() || undefined, logradouro: form.logradouro.trim(), numero: form.numero.trim(),
        complemento: form.complemento.trim() || undefined, bairro: form.bairro.trim(), cidade: form.cidade.trim(), estado: form.estado.trim(),
        responsavelNome: form.responsavelNome.trim(), responsavelCpf: form.responsavelCpf.trim(), responsavelCrc: form.responsavelCrc.trim(),
        responsavelTelefone: form.responsavelTelefone.trim(), responsavelWhatsapp: form.responsavelWhatsapp.trim(), responsavelEmail: form.responsavelEmail.trim(),
        possuiAcesso: form.possuiAcesso, emailAcesso: form.possuiAcesso ? form.emailAcesso.trim() : undefined,
        login: form.possuiAcesso ? form.login.trim() : undefined, perfilAcesso: form.possuiAcesso ? form.perfilAcesso : null,
        ultimoAcesso: escritorioAtual?.ultimoAcesso ?? null,
        permissoes: form.permissoes, status: form.status,
      };

      if (modo === "editar" && id) {
        await escritoriosContabeisService.update(id, payload, autor);
        navigate("/contabilidade/escritorios");
      } else {
        const criado = await escritoriosContabeisService.create(payload, autor);
        if (form.possuiAcesso) {
          let senha = criado.senhaTemporaria ?? "";
          if (form.senhaModo === "MANUAL" && form.senhaManual.trim()) {
            senha = form.senhaManual.trim();
            await escritoriosContabeisService.update(criado.id, { senhaTemporaria: senha }, autor);
          }
          setCredenciais({ nome: criado.nomeFantasia, login: criado.login ?? "", senha });
        } else {
          navigate("/contabilidade/escritorios");
        }
      }
    } catch {
      setErro("Não foi possível salvar o escritório. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6 text-white">
        <ContabPageHeader title="Escritórios Contábeis" back />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  if (credenciais) {
    return (
      <div className="space-y-4 p-6 text-white">
        <ContabPageHeader title="Acesso à Plataforma TechDriver" subtitle="Credenciais geradas — simulação do e-mail enviado ao escritório." />
        <SectionCard title="Convite Enviado" description={`Um e-mail de acesso foi enviado para ${form.emailAcesso}.`}>
          <div className="space-y-2.5 rounded-lg border border-neutral-800 bg-neutral-950/60 p-4 text-sm">
            <p><span className="text-neutral-500">Escritório:</span> <span className="font-semibold text-white">{credenciais.nome}</span></p>
            <p><span className="text-neutral-500">Login:</span> <span className="font-semibold text-white">{credenciais.login}</span></p>
            <p className="flex items-center gap-2"><span className="text-neutral-500">Senha Temporária:</span> <span className="font-mono font-semibold text-[#3C82FF]">{credenciais.senha}</span></p>
            <p><span className="text-neutral-500">Link de Acesso:</span> <span className="font-semibold text-white">app.techdriver.com.br/login</span></p>
          </div>
          <div className="mt-3.5 flex items-start gap-2.5 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-300">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
            <p>A troca de senha será obrigatória no primeiro login. O escritório foi cadastrado com sucesso.</p>
          </div>
          <button onClick={() => navigate("/contabilidade/escritorios")} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <ClipboardCopy size={15} /> Concluir e Voltar à Listagem
          </button>
        </SectionCard>
      </div>
    );
  }

  const titulo = modo === "novo" ? "Novo Escritório Contábil" : modo === "editar" ? "Editar Escritório Contábil" : (escritorioAtual?.nomeFantasia ?? "Escritório Contábil");

  return (
    <div className="space-y-4 p-6 text-white">
      <ContabPageHeader
        title={titulo}
        subtitle={modo === "visualizar" ? "Visualização somente leitura." : "Preencha os dados do escritório contábil."}
        back
        actions={readOnly && escritorioAtual ? (
          <button onClick={() => navigate(`/contabilidade/escritorios/${escritorioAtual.id}/editar`)} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <Pencil size={15} /> Editar
          </button>
        ) : undefined}
      />
      <ContabTopNav />

      {erro && <div className="rounded-xl border border-red-800/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">{erro}</div>}

      <div className="space-y-4">
        <DadosEmpresaCard form={form} setForm={setForm} readOnly={readOnly} />
        <ResponsavelTecnicoCard form={form} setForm={setForm} readOnly={readOnly} />

        {rede.isMaster && (
          <SectionCard title="Franquias Atendidas" description="Selecione as franquias que este escritório atende. Nenhuma selecionada = toda a rede.">
            <div className="flex flex-wrap gap-2">
              {rede.tenants.map((t) => (
                <label key={t.id} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${form.franquiasVinculadas.includes(t.id) ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>
                  <input type="checkbox" className="hidden" disabled={readOnly} checked={form.franquiasVinculadas.includes(t.id)} onChange={() => toggleFranquia(t.id)} />
                  {t.name}
                </label>
              ))}
              {rede.tenants.length === 0 && <p className="text-sm text-neutral-500">Nenhuma franquia cadastrada.</p>}
            </div>
          </SectionCard>
        )}

        <AcessoSistemaCard form={form} setForm={setForm} statusAcessoAtual={escritorioAtual?.statusAcesso} readOnly={readOnly} />

        <SectionCard title="Permissões do Sistema" description={`${contagemPermissoes.ativas} de ${contagemPermissoes.total} permissões concedidas.`}>
          <PermissoesTree value={form.permissoes} onChange={(p) => setForm((f) => ({ ...f, permissoes: p }))} readOnly={readOnly} />
        </SectionCard>

        {!readOnly && (
          <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 backdrop-blur">
            <button type="button" onClick={() => navigate("/contabilidade/escritorios")} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900">Cancelar</button>
            <button type="button" onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Formulario;
