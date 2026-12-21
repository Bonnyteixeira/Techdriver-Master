import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Clock, MessageSquare, Pencil, UserRound } from "lucide-react";
import { buscarMotorista, Motorista, aprovarMotorista, reprovarCadastroMotorista, enviarMensagemMotorista, iniciarAnaliseMotorista, buscarServicosPersonalizadosMotorista, ServicoPersonalizadoMotorista } from "../../../../../services/motoristas.service";
import { documentosEnviadosService, SituacaoDocumentoMotorista } from "../../../../../services/motoristas-mock.service";
import { contractsService, Contract } from "../../../../../services/contracts.service";
import { billingPlansService, BillingPlan } from "../../../../../services/billing-plans.service";
import { MotoristasPageHeader, MotoristasTopNav, MotoristaStatusBadge, StarRating, MotivoDialog } from "../../../components/shared";
import { InfoCard, BancariosSection, ContratoSection, ModalidadeSection, ServicosSection } from "../../../components/cadastroSections";
import { DocumentosMotoristaSection, VisualizadorDocumento, FonteDocumento } from "../../../components/DocumentosMotorista";
import { VeiculosMotoristaSection } from "../../../components/VeiculosMotorista";
import { MensagemDialog } from "../../../components/MensagemDialog";
import { dataBR, dataPassou } from "../../../../../components/PerfilPessoa";
import { useCarregamento } from "../../../../../hooks/useCarregamento";

// Página única de análise: quem decide um cadastro compara informação entre
// seções (foto x documento, veículo x categoria), então tudo fica visível com
// âncoras no topo. Documentos e veículos mostram as IMAGENS enviadas (miniatura
// + visualizador ampliado), baixadas pelas rotas autenticadas que registram a
// visualização na auditoria — nada de base64 de todos os arquivos de uma vez.
const SECOES = [
  { id: "pessoais", label: "Dados Pessoais" },
  { id: "documentos", label: "Documentos" },
  { id: "veiculos", label: "Veículos" },
  { id: "servicos", label: "Serviços" },
  { id: "bancario", label: "Dados Bancários" },
  { id: "contrato", label: "Contrato" },
  { id: "modalidade", label: "Modalidade" },
];

const SUGESTOES_REPROVACAO = ["Documento ilegível", "Documento vencido", "Documento incorreto", "Documento incompleto"];

const idade = (nascimento?: string | null) => {
  if (!nascimento) return null;
  const n = new Date(nascimento);
  if (Number.isNaN(n.getTime())) return null;
  const hoje = new Date();
  let a = hoje.getFullYear() - n.getFullYear();
  if (hoje.getMonth() < n.getMonth() || (hoje.getMonth() === n.getMonth() && hoje.getDate() < n.getDate())) a -= 1;
  return a;
};

const AnaliseCadastro: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [contrato, setContrato] = useState<Contract | null>(null);
  const [plano, setPlano] = useState<BillingPlan | null>(null);
  const [servicos, setServicos] = useState<ServicoPersonalizadoMotorista[]>([]);
  const [situacaoDocs, setSituacaoDocs] = useState<SituacaoDocumentoMotorista[] | null>(null);
  const [versaoDocs, setVersaoDocs] = useState(0);
  const [erro, setErro] = useState<string | null>(null);

  const [reprovandoDoc, setReprovandoDoc] = useState<{ id: string; nome: string } | null>(null);
  const [assuntoMensagem, setAssuntoMensagem] = useState<string | null>(null);
  const [reprovandoCadastro, setReprovandoCadastro] = useState(false);
  const [processando, setProcessando] = useState(false);
  const [fotoAberta, setFotoAberta] = useState<FonteDocumento | null>(null);

  const { loading } = useCarregamento(async (ativo) => {
    if (!id) return;
    try {
      const m = await buscarMotorista(id);
      // Abrir a análise tira de PENDENTE para EM_ANALISE (idempotente).
      const atualizado = m.status === "PENDENTE" ? await iniciarAnaliseMotorista(id) : m;
      if (!ativo()) return;
      setMotorista(atualizado);
      const [contratoRes, planos, servicosRes] = await Promise.all([
        atualizado.contractId ? contractsService.get(atualizado.contractId).catch(() => null) : Promise.resolve(null),
        billingPlansService.listAll(atualizado.tenantId).catch(() => [] as BillingPlan[]),
        buscarServicosPersonalizadosMotorista(id).catch(() => [] as ServicoPersonalizadoMotorista[]),
      ]);
      if (!ativo()) return;
      setContrato(contratoRes);
      setPlano(planos.find((p) => p.id === atualizado.billingPlanId) ?? null);
      setServicos(servicosRes);
    } catch (e) {
      const st = (e as { response?: { status?: number } })?.response?.status;
      if (ativo()) setErro(st === 404 ? "Motorista não encontrado." : st === 403 ? "Você não tem acesso a este cadastro." : "Não foi possível carregar o cadastro agora.");
    }
  }, [id]);

  // Central de Pendências — derivada da situação real dos documentos.
  const pendencias: { texto: string; tipo: "falta" | "reprovado" | "analise" }[] = [];
  for (const d of situacaoDocs ?? []) {
    if (!d.ativo) continue;
    if (!d.atual && d.obrigatorio) pendencias.push({ texto: `${d.nome}: não enviado`, tipo: "falta" });
    else if (d.atual?.status === "REPROVADO") pendencias.push({ texto: `${d.nome}: reprovado${d.atual.motivoReprovacao ? ` (${d.atual.motivoReprovacao})` : ""}`, tipo: "reprovado" });
    else if (d.atual?.status === "PENDENTE") pendencias.push({ texto: `${d.nome}: aguardando sua análise`, tipo: "analise" });
  }
  const bloqueantes = pendencias.filter((p) => p.tipo !== "analise").length;
  const emAnalise = pendencias.length - bloqueantes;

  const recarregarMotorista = async () => { if (id) setMotorista(await buscarMotorista(id)); };

  const acoesDocumento = {
    aprovar: async (documentoId: string) => { await documentosEnviadosService.decidir(documentoId, "APROVADO"); },
    reprovar: (documentoId: string, nome: string) => setReprovandoDoc({ id: documentoId, nome }),
    pedirReenvio: async (documentoId: string) => { await documentosEnviadosService.solicitarReenvio(documentoId); await recarregarMotorista(); },
  };

  const reprovarDocumento = async (motivo: string) => {
    if (!reprovandoDoc) return;
    await documentosEnviadosService.decidir(reprovandoDoc.id, "REPROVADO", motivo);
    setVersaoDocs((v) => v + 1);
    await recarregarMotorista();
  };

  const enviarMensagem = async (assunto: string, mensagem: string) => {
    if (!id) return;
    setMotorista(await enviarMensagemMotorista(id, assunto, mensagem));
  };

  const aprovarCadastro = async () => {
    if (!id) return;
    setProcessando(true);
    try { setMotorista(await aprovarMotorista(id)); } finally { setProcessando(false); }
  };

  const reprovarCadastro = async (motivo: string) => {
    if (!id) return;
    setMotorista(await reprovarCadastroMotorista(id, motivo));
  };

  if (erro) return <div className="p-6"><p className="rounded-lg border border-red-800/40 bg-red-950/20 p-4 text-sm text-red-300">{erro}</p></div>;
  if (loading || !motorista) return <div className="p-6 text-neutral-400">Carregando cadastro…</div>;

  const finalizado = motorista.status === "REPROVADO" || motorista.status === "ATIVO";
  const semAcessoApp = !motorista.userId;
  const anos = idade(motorista.birthDate);
  const cnhVencida = motorista.cnhExpiry ? dataPassou(motorista.cnhExpiry) : false;
  const endereco = [
    [motorista.address, motorista.addressNumber].filter(Boolean).join(", "),
    motorista.addressComplement,
    motorista.neighborhood,
  ].filter(Boolean).join(" · ");
  const cidade = [motorista.city, motorista.state].filter(Boolean).join(" / ");

  return (
    <div className="space-y-4 p-6 pb-28 text-white">
      <MotoristasPageHeader title="Análise de Cadastro" subtitle="Revise dados, documentos e veículos e decida o cadastro do motorista." back />
      <MotoristasTopNav />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            {motorista.profilePhotoUrl ? (
              <button type="button" title="Ampliar foto de perfil" onClick={() => setFotoAberta({ tipo: "cadastro", url: motorista.profilePhotoUrl!, titulo: `Foto de perfil — ${motorista.name}` })} className="shrink-0 rounded-full ring-2 ring-neutral-700 transition hover:ring-[#3C82FF]">
                <img src={motorista.profilePhotoUrl} alt={motorista.name} className="h-20 w-20 rounded-full object-cover" />
              </button>
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><UserRound size={30} /></div>
            )}
            <div>
              <h2 className="text-xl font-semibold text-white">{motorista.name}</h2>
              <p className="text-sm text-neutral-400">{motorista.email}{motorista.phone ? ` · ${motorista.phone}` : ""}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <MotoristaStatusBadge status={motorista.status} />
                <StarRating value={motorista.rating} />
                <span className="text-xs text-neutral-500">Cadastrado em {dataBR(motorista.createdAt)}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => navigate(`/motoristas/${motorista.id}/editar`)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900">
              <Pencil size={14} /> Editar cadastro
            </button>
            <button
              onClick={() => setAssuntoMensagem("")}
              disabled={semAcessoApp}
              title={semAcessoApp ? "Motorista sem conta de acesso vinculada — não é possível entregar mensagem no app." : undefined}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <MessageSquare size={15} /> Enviar mensagem
            </button>
          </div>
        </div>
      </div>

      {situacaoDocs && (
        pendencias.length > 0 ? (
          <div className={`rounded-xl border p-4 ${bloqueantes ? "border-amber-800/40 bg-amber-500/10" : "border-[#3C82FF]/30 bg-[#3C82FF]/10"}`}>
            <div className={`mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold ${bloqueantes ? "text-amber-300" : "text-[#8AB4FF]"}`}>
              <span className="inline-flex items-center gap-1.5">{bloqueantes ? <AlertTriangle size={15} /> : <Clock size={15} />} Central de Pendências</span>
              {bloqueantes > 0 && <span className="text-xs font-normal">{bloqueantes} pendência{bloqueantes > 1 ? "s" : ""} do motorista</span>}
              {emAnalise > 0 && <span className="text-xs font-normal">{emAnalise} documento{emAnalise > 1 ? "s" : ""} aguardando sua análise</span>}
            </div>
            <ul className="list-inside list-disc space-y-0.5 text-sm text-neutral-200">
              {pendencias.map((p) => <li key={p.texto} className={p.tipo === "analise" ? "text-neutral-300" : "text-amber-200"}>{p.texto}</li>)}
            </ul>
          </div>
        ) : !situacaoDocs.some((d) => d.ativo && d.obrigatorio) ? (
          <div className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-sm text-neutral-300">
            <AlertTriangle size={15} className="text-amber-300" /> A operação deste motorista não exige nenhum documento obrigatório — confira os documentos e veículos abaixo antes de decidir.
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-800/40 bg-emerald-500/10 p-4 text-sm font-semibold text-emerald-300">
            <CheckCircle2 size={15} /> Todos os documentos obrigatórios foram aprovados.
          </div>
        )
      )}

      <div className="sticky top-0 z-10 -mx-1 flex flex-nowrap gap-2 overflow-x-auto border-b border-neutral-800 bg-neutral-950/90 px-1 py-2 backdrop-blur">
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

      <div id="pessoais" className="scroll-mt-16 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h3 className="mb-3.5 text-lg font-semibold text-white">Dados Pessoais</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <InfoCard label="Nome" value={motorista.name} />
          <InfoCard label="CPF" value={motorista.cpf} />
          <InfoCard label="Nascimento" value={motorista.birthDate ? `${dataBR(motorista.birthDate)}${anos !== null ? ` (${anos} anos)` : ""}` : "—"} />
          <InfoCard label="Telefone" value={motorista.phone || "—"} />
          <InfoCard label="E-mail" value={motorista.email} />
          <InfoCard label="CNH — número" value={motorista.cnhNumber || "—"} />
          <InfoCard label="CNH — categoria" value={motorista.cnhCategory || "—"} />
          <InfoCard label="CNH — validade" value={motorista.cnhExpiry ? <span className={cnhVencida ? "text-red-400" : undefined}>{dataBR(motorista.cnhExpiry)}{cnhVencida ? " (vencida)" : ""}</span> : "—"} />
          <div className="sm:col-span-2"><InfoCard label="Endereço" value={endereco || "—"} /></div>
          <InfoCard label="Cidade / UF" value={cidade || "—"} />
          <InfoCard label="CEP" value={motorista.zipCode || "—"} />
        </div>
      </div>

      <div id="documentos" className="scroll-mt-16">
        <DocumentosMotoristaSection
          motorista={motorista}
          analise={finalizado ? undefined : acoesDocumento}
          miniaturas
          versao={versaoDocs}
          onCarregado={setSituacaoDocs}
        />
      </div>

      <div id="veiculos" className="scroll-mt-16"><VeiculosMotoristaSection motoristaId={motorista.id} tenantId={motorista.tenantId} /></div>

      <div id="servicos" className="scroll-mt-16"><ServicosSection servicos={servicos} /></div>

      <div id="bancario" className="scroll-mt-16">
        <BancariosSection
          motorista={motorista}
          actions={
            <button onClick={() => setAssuntoMensagem("Correção dos dados bancários")} disabled={semAcessoApp} className="rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900 disabled:cursor-not-allowed disabled:opacity-40">
              Solicitar correção
            </button>
          }
        />
      </div>

      <div id="contrato" className="scroll-mt-16"><ContratoSection contrato={contrato} motorista={motorista} /></div>

      <div id="modalidade" className="scroll-mt-16"><ModalidadeSection plano={plano} /></div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-neutral-800 bg-neutral-950/95 p-4 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-3">
          {finalizado ? (
            <span className="text-sm text-neutral-400">Cadastro já finalizado — status atual: <MotoristaStatusBadge status={motorista.status} /></span>
          ) : (
            <>
              {bloqueantes > 0 && <span className="mr-auto text-xs text-amber-300">{bloqueantes} pendência{bloqueantes > 1 ? "s" : ""} em aberto nos documentos</span>}
              <button onClick={() => setReprovandoCadastro(true)} className="rounded-lg border border-red-800/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/20">
                Reprovar cadastro
              </button>
              <button onClick={() => void aprovarCadastro()} disabled={processando} className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50">
                {processando ? "Aprovando…" : "Aprovar motorista"}
              </button>
            </>
          )}
        </div>
      </div>

      <MotivoDialog
        open={!!reprovandoDoc}
        onOpenChange={(o) => !o && setReprovandoDoc(null)}
        title={`Reprovar documento — ${reprovandoDoc?.nome ?? ""}`}
        description="O motivo é obrigatório e será enviado como mensagem interna ao motorista."
        confirmLabel="Reprovar documento"
        destructive
        sugestoes={SUGESTOES_REPROVACAO}
        onConfirm={reprovarDocumento}
      />

      <MensagemDialog
        open={assuntoMensagem !== null}
        onOpenChange={(o) => !o && setAssuntoMensagem(null)}
        title={`Enviar mensagem — ${motorista.name}`}
        description="Enviada como mensagem interna (in-app) ao motorista."
        assuntoInicial={assuntoMensagem ?? ""}
        mostrarSugestoes={!!assuntoMensagem}
        onConfirm={enviarMensagem}
      />

      <MotivoDialog
        open={reprovandoCadastro}
        onOpenChange={setReprovandoCadastro}
        title="Reprovar cadastro"
        description="O motivo é obrigatório, será registrado na auditoria e enviado ao motorista."
        confirmLabel="Reprovar cadastro"
        destructive
        onConfirm={reprovarCadastro}
      />

      <VisualizadorDocumento fonte={fotoAberta} onClose={() => setFotoAberta(null)} />
    </div>
  );
};

export default AnaliseCadastro;
