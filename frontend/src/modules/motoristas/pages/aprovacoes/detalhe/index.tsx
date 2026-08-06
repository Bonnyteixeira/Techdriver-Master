import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, MessageSquare, RefreshCw, UserRound, XCircle } from "lucide-react";
import { buscarMotorista, Motorista, aprovarMotorista, reprovarCadastroMotorista, enviarMensagemMotorista, iniciarAnaliseMotorista, buscarServicosPersonalizadosMotorista, ServicoPersonalizadoMotorista } from "../../../../../services/motoristas.service";
import { documentosEnviadosService, DocumentoEnviado, tiposDocumentoService, TipoDocumento } from "../../../../../services/motoristas-mock.service";
import { listarVeiculos, Veiculo } from "../../../../../services/veiculos.service";
import { contractsService, Contract } from "../../../../../services/contracts.service";
import { billingPlansService, BillingPlan } from "../../../../../services/billing-plans.service";
import { serviceCategoriesService } from "../../../../../services/service-categories.service";
import { MotoristasPageHeader, MotoristasTopNav, MotoristaStatusBadge, StarRating, MotivoDialog } from "../../../components/shared";
import { InfoCard, VeiculoSection, DocumentosSection, BancariosSection, ContratoSection, ModalidadeSection, ServicosSection } from "../../../components/cadastroSections";
import { MensagemDialog } from "../../../components/MensagemDialog";

// Antes eram 6 abas separadas — quem está decidindo um cadastro precisa
// comparar informação entre seções (foto x documento, veículo x categoria
// etc.), então virou uma página única com âncoras de atalho no topo em vez
// de esconder tudo atrás de cliques.
const SECOES = [
  { id: "pessoais", label: "Dados Pessoais" },
  { id: "veiculo", label: "Veículo" },
  { id: "documentos", label: "Documentos" },
  { id: "servicos", label: "Serviços" },
  { id: "bancario", label: "Dados Bancários" },
  { id: "contrato", label: "Contrato" },
  { id: "modalidade", label: "Modalidade" },
];

const SUGESTOES_REPROVACAO = ["Documento ilegível", "Documento vencido", "Documento incorreto", "Documento incompleto"];

const AnaliseCadastro: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [categoriaNome, setCategoriaNome] = useState<string | null>(null);
  const [documentos, setDocumentos] = useState<DocumentoEnviado[]>([]);
  const [tipos, setTipos] = useState<TipoDocumento[]>([]);
  const [contrato, setContrato] = useState<Contract | null>(null);
  const [plano, setPlano] = useState<BillingPlan | null>(null);
  const [servicos, setServicos] = useState<ServicoPersonalizadoMotorista[]>([]);
  const [loading, setLoading] = useState(true);

  const [reprovandoDoc, setReprovandoDoc] = useState<DocumentoEnviado | null>(null);
  const [mensagemDoc, setMensagemDoc] = useState<DocumentoEnviado | null>(null);
  const [mensagemAvulsa, setMensagemAvulsa] = useState(false);
  const [reprovandoCadastro, setReprovandoCadastro] = useState(false);
  const [processando, setProcessando] = useState(false);

  const carregar = async () => {
    if (!id) return;
    setLoading(true);
    const m = await buscarMotorista(id);
    // Franquia abriu a análise — sai de PENDENTE pra EM_ANALISE (idempotente,
    // não faz nada se já passou desse ponto).
    const atualizado = m.status === "PENDENTE" ? await iniciarAnaliseMotorista(id) : m;
    setMotorista(atualizado);

    const [veiculosRes, docs, tiposRes, contratoRes, planos, servicosRes] = await Promise.all([
      listarVeiculos({ motoristaId: id, limit: 1 }),
      documentosEnviadosService.list(undefined, atualizado.tenantId, id),
      tiposDocumentoService.list(atualizado.tenantId),
      atualizado.contractId ? contractsService.get(atualizado.contractId).catch(() => null) : Promise.resolve(null),
      billingPlansService.listAll(atualizado.tenantId).catch(() => []),
      buscarServicosPersonalizadosMotorista(id).catch(() => []),
    ]);
    const v = veiculosRes.data[0] ?? null;
    setVeiculo(v);
    setDocumentos(docs);
    setTipos(tiposRes);
    setContrato(contratoRes);
    setPlano(planos.find((p) => p.id === atualizado.billingPlanId) ?? null);
    setServicos(servicosRes);
    if (v?.serviceCategoryId) {
      const cat = await serviceCategoriesService.get(v.serviceCategoryId).catch(() => null);
      setCategoriaNome(cat?.name ?? null);
    }
    setLoading(false);
  };

  useEffect(() => { void carregar(); }, [id]);

  // Central de Pendências — derivada dos documentos, sem tabela própria:
  // obrigatório sem envio = "pendente", enviado e reprovado = "reprovado".
  const pendencias = useMemo(() => {
    const enviados = new Map(documentos.map((d) => [d.tipoDocumentoId, d]));
    const itens: string[] = [];
    for (const tipo of tipos) {
      const doc = enviados.get(tipo.id);
      if (!doc && tipo.obrigatorio) itens.push(`${tipo.nome} pendente`);
      if (doc?.status === "REPROVADO") itens.push(`${tipo.nome} reprovado`);
    }
    return itens;
  }, [documentos, tipos]);

  const refrescarDocumentos = async () => {
    if (!motorista) return;
    const docs = await documentosEnviadosService.list(undefined, motorista.tenantId, motorista.id);
    setDocumentos(docs);
  };

  const aprovarDocumento = async (doc: DocumentoEnviado) => {
    const atualizado = await documentosEnviadosService.decidir(doc.id, "APROVADO");
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === doc.id ? atualizado : d)));
  };

  const reprovarDocumento = async (motivo: string) => {
    if (!reprovandoDoc) return;
    const atualizado = await documentosEnviadosService.decidir(reprovandoDoc.id, "REPROVADO", motivo);
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === reprovandoDoc.id ? atualizado : d)));
    const m = await buscarMotorista(id!);
    setMotorista(m);
  };

  const solicitarReenvio = async (doc: DocumentoEnviado) => {
    const atualizado = await documentosEnviadosService.solicitarReenvio(doc.id);
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === doc.id ? atualizado : d)));
    const m = await buscarMotorista(id!);
    setMotorista(m);
  };

  const enviarMensagemAoDoc = async (assunto: string, mensagem: string) => {
    if (!id) return;
    const m = await enviarMensagemMotorista(id, assunto, mensagem);
    setMotorista(m);
  };

  const aprovarCadastro = async () => {
    if (!id) return;
    setProcessando(true);
    try {
      const m = await aprovarMotorista(id);
      setMotorista(m);
    } finally {
      setProcessando(false);
    }
  };

  const reprovarCadastro = async (motivo: string) => {
    if (!id) return;
    const m = await reprovarCadastroMotorista(id, motivo);
    setMotorista(m);
  };

  if (loading || !motorista) return <div className="p-6 text-white">Carregando cadastro...</div>;

  const podeAprovar = motorista.status !== "ATIVO" && motorista.status !== "REPROVADO";
  const semAcessoApp = !motorista.userId;

  return (
    <div className="space-y-4 p-6 pb-28 text-white">
      <MotoristasPageHeader title="Análise de Cadastro" subtitle="Revise os dados, documentos e decida o cadastro do motorista." back />
      <MotoristasTopNav />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            {motorista.profilePhotoUrl ? (
              <img src={motorista.profilePhotoUrl} alt={motorista.name} className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><UserRound size={26} /></div>
            )}
            <div>
              <h2 className="text-xl font-semibold text-white">{motorista.name}</h2>
              <p className="text-sm text-neutral-400">{motorista.email}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <MotoristaStatusBadge status={motorista.status} />
                <StarRating value={motorista.rating} />
              </div>
            </div>
          </div>
          <button
            onClick={() => setMensagemAvulsa(true)}
            disabled={semAcessoApp}
            title={semAcessoApp ? "Motorista sem conta de acesso vinculada (cadastro feito pelo admin) — não é possível entregar mensagem no app." : undefined}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <MessageSquare size={15} /> Enviar Mensagem
          </button>
        </div>
      </div>

      {pendencias.length > 0 && (
        <div className="rounded-xl border border-amber-800/40 bg-amber-500/10 p-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-amber-300"><AlertTriangle size={15} /> Central de Pendências</div>
          <ul className="list-inside list-disc space-y-0.5 text-sm text-amber-200">
            {pendencias.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}

      <div className="flex flex-nowrap gap-2 overflow-x-auto border-b border-neutral-800 pb-2">
        {SECOES.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
            className="shrink-0 rounded-lg border border-neutral-800 bg-neutral-900 px-3.5 py-1.5 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800 hover:text-white"
          >
            {s.label}
          </a>
        ))}
      </div>

      <div id="pessoais" className="scroll-mt-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h3 className="mb-3.5 text-lg font-semibold text-white">Dados Pessoais</h3>
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <InfoCard label="Nome" value={motorista.name} />
          <InfoCard label="CPF" value={motorista.cpf} />
          <InfoCard label="Nascimento" value={motorista.birthDate ? new Date(motorista.birthDate).toLocaleDateString("pt-BR") : "—"} />
          <InfoCard label="Telefone" value={motorista.phone} />
          <InfoCard label="E-mail" value={motorista.email} />
        </div>
        <button onClick={() => navigate(`/motoristas/${motorista.id}/editar`)} className="mt-3.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">
          Editar Dados Pessoais
        </button>
      </div>

      <div id="veiculo" className="scroll-mt-4"><VeiculoSection veiculo={veiculo} categoriaNome={categoriaNome} /></div>

      <div id="documentos" className="scroll-mt-4">
        <DocumentosSection
          documentos={documentos}
          renderAcoes={(doc) => doc.status === "PENDENTE" && (
            <>
              <button onClick={() => void aprovarDocumento(doc)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-800/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 transition" title="Aprovar"><CheckCircle2 size={14} /></button>
              <button onClick={() => setReprovandoDoc(doc)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-800/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition" title="Reprovar"><XCircle size={14} /></button>
              <button onClick={() => void solicitarReenvio(doc)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-amber-500 hover:text-white transition" title="Solicitar Reenvio"><RefreshCw size={14} /></button>
            </>
          )}
        />
      </div>

      <div id="servicos" className="scroll-mt-4"><ServicosSection servicos={servicos} /></div>

      <div id="bancario" className="scroll-mt-4">
        <BancariosSection
          motorista={motorista}
          actions={
            <button onClick={() => setMensagemDoc({ id: "banco", motoristaId: motorista.id, motoristaNome: motorista.name, tipoDocumentoId: "", tipoDocumentoNome: "Dados Bancários", arquivoUrl: "", dataEnvio: "", status: "PENDENTE" })} className="rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">
              Solicitar Correção
            </button>
          }
        />
      </div>

      <div id="contrato" className="scroll-mt-4"><ContratoSection contrato={contrato} motorista={motorista} /></div>

      <div id="modalidade" className="scroll-mt-4"><ModalidadeSection plano={plano} /></div>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-neutral-800 bg-neutral-950/95 p-4 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-2">
          {motorista.status === "REPROVADO" || motorista.status === "ATIVO" ? (
            <span className="text-sm text-neutral-400">Cadastro já finalizado — status atual: <MotoristaStatusBadge status={motorista.status} /></span>
          ) : (
            <>
              <button onClick={() => setReprovandoCadastro(true)} className="rounded-lg border border-red-800/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-300 hover:bg-red-500/20 transition">
                Reprovar Cadastro
              </button>
              <button onClick={() => void aprovarCadastro()} disabled={!podeAprovar || processando} className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50">
                {processando ? "Aprovando..." : "Aprovar Motorista"}
              </button>
            </>
          )}
        </div>
      </div>

      <MotivoDialog
        open={!!reprovandoDoc}
        onOpenChange={(o) => !o && setReprovandoDoc(null)}
        title={`Reprovar documento — ${reprovandoDoc?.tipoDocumentoNome ?? ""}`}
        description="O motivo é obrigatório e será enviado como mensagem interna ao motorista."
        confirmLabel="Reprovar Documento"
        destructive
        sugestoes={SUGESTOES_REPROVACAO}
        onConfirm={reprovarDocumento}
      />

      <MensagemDialog
        open={!!mensagemDoc}
        onOpenChange={(o) => !o && setMensagemDoc(null)}
        title={`Enviar mensagem — ${mensagemDoc?.tipoDocumentoNome ?? ""}`}
        description="Enviada como mensagem interna (in-app) ao motorista."
        assuntoInicial={mensagemDoc ? `Pendência: ${mensagemDoc.tipoDocumentoNome}` : ""}
        mostrarSugestoes
        onConfirm={async (assunto, mensagem) => { await enviarMensagemAoDoc(assunto, mensagem); await refrescarDocumentos(); }}
      />

      <MensagemDialog
        open={mensagemAvulsa}
        onOpenChange={setMensagemAvulsa}
        title={`Enviar mensagem — ${motorista.name}`}
        description="Enviada como mensagem interna (in-app) ao motorista."
        onConfirm={enviarMensagemAoDoc}
      />

      <MotivoDialog
        open={reprovandoCadastro}
        onOpenChange={setReprovandoCadastro}
        title="Reprovar cadastro"
        description="O motivo é obrigatório, será registrado na auditoria e enviado ao motorista."
        confirmLabel="Reprovar Cadastro"
        destructive
        onConfirm={reprovarCadastro}
      />
    </div>
  );
};

export default AnaliseCadastro;
