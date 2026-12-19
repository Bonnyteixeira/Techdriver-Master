import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Activity, BadgeCheck, CalendarClock, Edit3, IdCard, MapPin, Phone, Route as RouteIcon, Star } from "lucide-react";
import { BotaoVoltar, Campo, GrupoCampos, Indicador, PerfilCabecalho, dataBR, dataPassou, mensagemErroPerfil } from "../../../../components/PerfilPessoa";
import { buscarMotorista, Motorista, buscarServicosPersonalizadosMotorista, ServicoPersonalizadoMotorista, gerarAcessoAppMotorista } from "../../../../services/motoristas.service";
import { BotaoGerarAcessoApp } from "../../../../components/CredenciaisAcessoApp";
import { categoriasHabilitadasService, CategoriasHabilitadas } from "../../../../services/motoristas-mock.service";
import { DocumentosMotoristaSection } from "../../components/DocumentosMotorista";
import { listarVeiculos, Veiculo } from "../../../../services/veiculos.service";
import { contractsService, Contract } from "../../../../services/contracts.service";
import { billingPlansService, BillingPlan } from "../../../../services/billing-plans.service";
import { serviceCategoriesService } from "../../../../services/service-categories.service";
import { MotoristasTopNav, MotoristaStatusBadge, StarRating, SectionCard } from "../../components/shared";
import { VeiculoSection, BancariosSection, ContratoSection, ModalidadeSection, ServicosSection } from "../../components/cadastroSections";
import { HistoricoCorridasSection, CarteiraSection, GanhosSection } from "../../components/operacionalSections";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const LISTA = "/motoristas/lista";
const TIPO = "MOTORISTA" as const;

const VisualizarMotorista: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [categorias, setCategorias] = useState<CategoriasHabilitadas | null>(null);
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [categoriaNome, setCategoriaNome] = useState<string | null>(null);
  const [contrato, setContrato] = useState<Contract | null>(null);
  const [plano, setPlano] = useState<BillingPlan | null>(null);
  const [servicos, setServicos] = useState<ServicoPersonalizadoMotorista[]>([]);

  const [erro, setErro] = useState<string | null>(null);

  // Categorias habilitadas é secundária: se falhar, o cadastro continua visível
  // (antes, o Promise.all derrubava a página inteira em "não encontrado").
  const { loading } = useCarregamento(() => {
    if (!id) return;
    setErro(null);
    return Promise.all([buscarMotorista(id), categoriasHabilitadasService.get(id).catch(() => null)])
      .then(([m, c]) => { setMotorista(m); setCategorias(c); })
      .catch((e) => { setMotorista(null); setErro(mensagemErroPerfil(e, "motorista")); });
  }, [id]);

  // Pendência de homologação (Master Frontend): a tela só mostrava dados
  // pessoais — nada de Veículo/Documentos/Dados Bancários/Modalidade/
  // Contrato, mesmo esses dados já existindo via API desde o autocadastro.
  const { loading: loadingExtras } = useCarregamento(() => {
    if (!id || !motorista) return;
    // Documentos: seção própria (DocumentosMotoristaSection) — situação por tipo
    // exigido, sem baixar o conteúdo de todos os arquivos de uma vez.
    return Promise.all([
      listarVeiculos({ motoristaId: id, limit: 1 }),
      motorista.contractId ? contractsService.get(motorista.contractId).catch(() => null) : Promise.resolve(null),
      billingPlansService.listAll(motorista.tenantId).catch(() => []),
      buscarServicosPersonalizadosMotorista(id).catch(() => []),
    ]).then(async ([veiculosRes, contratoRes, planos, servicosRes]) => {
      const v = veiculosRes.data[0] ?? null;
      setVeiculo(v);
      setContrato(contratoRes);
      setPlano(planos.find((p) => p.id === motorista.billingPlanId) ?? null);
      setServicos(servicosRes);
      if (v?.serviceCategoryId) {
        const cat = await serviceCategoriesService.get(v.serviceCategoryId).catch(() => null);
        setCategoriaNome(cat?.name ?? null);
      }
    });
  }, [id, motorista]);

  const cabecalho = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <BotaoVoltar lista={LISTA} rotulo="Voltar para Motoristas" />
        <h1 className="text-2xl font-bold text-white">Detalhes do Motorista</h1>
        <p className="text-sm text-neutral-400">Dados completos e situação atual do motorista.</p>
      </div>
      {motorista && (
        <div className="flex flex-wrap gap-2">
          <BotaoGerarAcessoApp
            perfil="MOTORISTA"
            temConta={!!motorista.userId}
            gerar={() => gerarAcessoAppMotorista(motorista.id)}
            onGerado={() => { if (!motorista.userId) buscarMotorista(motorista.id).then(setMotorista).catch(() => undefined); }}
          />
          <button onClick={() => navigate(`/motoristas/${motorista.id}/editar`)} className="inline-flex items-center gap-1.5 self-start rounded-lg bg-[#0055FF] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] sm:self-auto">
            <Edit3 size={15} /> Editar
          </button>
        </div>
      )}
    </div>
  );

  if (loading) return <div className="space-y-8 p-6 text-white">{cabecalho}<MotoristasTopNav /><p className="text-sm text-neutral-500">Carregando motorista...</p></div>;
  if (!motorista) {
    return (
      <div className="space-y-8 p-6 text-white">
        {cabecalho}
        <MotoristasTopNav />
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 text-sm text-neutral-400">{erro ?? "Motorista não encontrado."}</div>
      </div>
    );
  }

  const categoriasAtivas = categorias
    ? [
        categorias.moto && "Moto", categorias.economico && "Econômico", categorias.executivo && "Executivo",
        categorias.suv && "SUV", categorias.taxi && "Táxi",
      ].filter(Boolean).join(", ") || "Nenhuma categoria habilitada"
    : "—";

  const m = motorista;
  const cnhVencida = dataPassou(m.cnhExpiry);
  return (
    <div className="space-y-8 p-6 text-white">
      {cabecalho}
      <MotoristasTopNav />

      <PerfilCabecalho
        tipo="MOTORISTA"
        nome={m.name}
        email={m.email}
        fotoUrl={m.profilePhotoUrl}
        selos={<><MotoristaStatusBadge status={m.status} /><StarRating value={m.rating} /></>}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador icone={<RouteIcon size={18} />} cor="#3C82FF" rotulo="Corridas" valor={m.totalRides.toLocaleString("pt-BR")} detalhe="total na plataforma" />
        <Indicador icone={<Star size={18} />} cor="#F59E0B" rotulo="Avaliação" valor={Number(m.rating ?? 0).toFixed(1)} detalhe="média recebida dos passageiros" />
        {/* Sem "Saldo": `motoristas.balance` é coluna legada que nada atualiza — o saldo real (wallets) está na seção Carteira. */}
        <Indicador
          icone={<BadgeCheck size={18} />}
          cor={cnhVencida ? "#EF4444" : "#00C896"}
          rotulo="Validade da CNH"
          valor={dataBR(m.cnhExpiry)}
          detalhe={!m.cnhExpiry ? "vencimento não cadastrado" : cnhVencida ? "CNH vencida" : "dentro da validade"}
        />
        <Indicador icone={<CalendarClock size={18} />} cor="#A855F7" rotulo="Última corrida" valor={m.totalRides === 0 && !m.lastRideAt ? "Nenhuma" : dataBR(m.lastRideAt)} detalhe={`cadastrado em ${dataBR(m.createdAt)}`} />
      </div>

      {m.suspensionReason && (
        <div className="rounded-xl border border-amber-800/40 bg-amber-950/20 p-3.5 text-sm text-amber-300">
          <span className="font-semibold">Motivo da restrição atual:</span> {m.suspensionReason}
        </div>
      )}

      <GrupoCampos tipo={TIPO} icone={<IdCard size={15} />} titulo="Dados pessoais">
        <Campo rotulo="Nome" valor={m.name} />
        <Campo rotulo="CPF" valor={m.cpf} />
        <Campo rotulo="Data de nascimento" valor={dataBR(m.birthDate)} />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<Phone size={15} />} titulo="Contato">
        <Campo rotulo="Telefone" valor={m.phone} />
        <Campo rotulo="E-mail" valor={m.email} umaLinha className="sm:col-span-2" />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<BadgeCheck size={15} />} titulo="Habilitação (CNH)">
        <Campo rotulo="Número da CNH" valor={m.cnhNumber} />
        <Campo rotulo="Categoria" valor={m.cnhCategory} />
        <Campo rotulo="Vencimento" valor={dataBR(m.cnhExpiry)} />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<MapPin size={15} />} titulo="Endereço">
        <Campo rotulo="CEP" valor={m.zipCode} />
        <Campo rotulo="Logradouro" valor={m.address} className="sm:col-span-2" />
        <Campo rotulo="Número" valor={m.addressNumber} />
        <Campo rotulo="Complemento" valor={m.addressComplement} />
        <Campo rotulo="Bairro" valor={m.neighborhood} />
        <Campo rotulo="Cidade" valor={m.city} />
        <Campo rotulo="Estado" valor={m.state} />
        <Campo rotulo="País" valor={m.country} />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<Activity size={15} />} titulo="Atividade na plataforma">
        <Campo rotulo="Total de corridas" valor={m.totalRides.toLocaleString("pt-BR")} />
        <Campo rotulo="Última corrida" valor={dataBR(m.lastRideAt)} />
        <Campo rotulo="Cadastrado em" valor={dataBR(m.createdAt)} />
        <Campo rotulo="Última atualização" valor={dataBR(m.updatedAt)} />
      </GrupoCampos>

      <SectionCard title="Categorias Habilitadas">
        <p className="text-sm text-neutral-300">{categoriasAtivas}</p>
      </SectionCard>

      <VeiculoSection veiculo={veiculo} categoriaNome={categoriaNome} loading={loadingExtras} />
      <HistoricoCorridasSection motoristaId={motorista.id} />
      <CarteiraSection motoristaId={motorista.id} />
      <GanhosSection motoristaId={motorista.id} />
      <DocumentosMotoristaSection motorista={motorista} />
      <ServicosSection servicos={servicos} loading={loadingExtras} />
      <BancariosSection motorista={motorista} />
      <ModalidadeSection plano={plano} loading={loadingExtras} />
      <ContratoSection contrato={contrato} motorista={motorista} loading={loadingExtras} />
    </div>
  );
};

export default VisualizarMotorista;
