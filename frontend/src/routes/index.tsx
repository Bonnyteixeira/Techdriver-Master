import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "../pages/login";
import ProtectedRoute from "../components/ProtectedRoute";
import ModuleRoute from "../components/ModuleRoute";
import ModuloLiberadoRoute from "../components/ModuloLiberadoRoute";
import PlataformaRoute from "../components/PlataformaRoute";

/* ======================================================
   LAYOUT GLOBAL
====================================================== */
import App from "../App";

/* ======================================================
   DASHBOARD CORPORATIVO
====================================================== */
const DashboardCorporativo = React.lazy(() => import("../modules/dashboard-corporativo/pages/DashboardCorporativo"));

/* ======================================================
   CENTRAL OPERACIONAL LIVE
====================================================== */
const CentralOperacionalLive = React.lazy(() => import("../modules/central-operacional-live/pages"));

/* ======================================================
   CORRIDAS TEMPO REAL
====================================================== */
const CorridasDashboard = React.lazy(() => import("../modules/corridas-tempo-real/pages/Dashboard"));
const CorridasListagem = React.lazy(() => import("../modules/corridas-tempo-real/pages/Listagem"));
const CorridasTempoRealAoVivo = React.lazy(() => import("../modules/corridas-tempo-real/pages/ao-vivo"));
const CorridasAgendadas = React.lazy(() => import("../modules/corridas-tempo-real/pages/agendadas"));
const CorridasCanceladasPage = React.lazy(() => import("../modules/corridas-tempo-real/pages/canceladas"));
const CentralMonitoramento = React.lazy(() => import("../modules/corridas-tempo-real/pages/monitoramento"));
const CorridasOcorrencias = React.lazy(() => import("../modules/corridas-tempo-real/pages/ocorrencias"));
const CorridasHistorico = React.lazy(() => import("../modules/corridas-tempo-real/pages/historico"));
const DetalheCorrida = React.lazy(() => import("../modules/corridas-tempo-real/pages/detalhe"));
const CorridasConfiguracoes = React.lazy(() => import("../modules/corridas-tempo-real/pages/configuracoes"));

/* ======================================================
   EXPANSÃO & VENDAS
====================================================== */
const ListagemFranquias = React.lazy(() => import("../modules/franquias/pages/Listagem"));
const MinhaMarcaLayout = React.lazy(() => import("../modules/minha-marca/components/Layout"));
const MinhaMarcaVisaoGeral = React.lazy(() => import("../modules/minha-marca/pages/VisaoGeral"));
const MinhaMarcaIdentidade = React.lazy(() => import("../modules/minha-marca/pages/Identidade"));
const MinhaMarcaImagens = React.lazy(() => import("../modules/minha-marca/pages/Imagens"));
const MinhaMarcaCores = React.lazy(() => import("../modules/minha-marca/pages/Cores"));
const MinhaMarcaTipografia = React.lazy(() => import("../modules/minha-marca/pages/Tipografia"));
const MinhaMarcaPainel = React.lazy(() => import("../modules/minha-marca/pages/Painel"));
const MinhaMarcaHistorico = React.lazy(() => import("../modules/minha-marca/pages/Historico"));
const CadastroFranquia = React.lazy(() => import("../modules/franquias/pages/Cadastro"));
const DetalhesFranquia = React.lazy(() => import("../modules/franquias/pages/Detalhes"));

/* ======================================================
   CENTRAL DE ATENDIMENTO
====================================================== */
const CentralAtendimentoDashboard = React.lazy(() => import("../modules/central-atendimento/pages/Dashboard"));
const CANovaSolicitacao = React.lazy(() => import("../modules/central-atendimento/pages/nova-solicitacao"));
const CAEmAtendimento = React.lazy(() => import("../modules/central-atendimento/pages/em-atendimento"));
const CAAgendadas = React.lazy(() => import("../modules/central-atendimento/pages/agendadas"));
const CAClientesFrequentes = React.lazy(() => import("../modules/central-atendimento/pages/clientes-frequentes"));
const CAHistorico = React.lazy(() => import("../modules/central-atendimento/pages/historico"));
const CAConfiguracoes = React.lazy(() => import("../modules/central-atendimento/pages/configuracoes"));

/* ======================================================
   SERVIÇOS PERSONALIZADOS
====================================================== */
const ServicosDashboard = React.lazy(() => import("../modules/servicos-personalizados/pages/Dashboard"));
const ServicosLista = React.lazy(() => import("../modules/servicos-personalizados/pages/servicos"));
const ServicoFormPage = React.lazy(() => import("../modules/servicos-personalizados/pages/servicos/ServicoForm"));
const ServicosCategorias = React.lazy(() => import("../modules/servicos-personalizados/pages/categorias"));
const ServicosTemplates = React.lazy(() => import("../modules/servicos-personalizados/pages/templates"));
const ServicosPrecificacao = React.lazy(() => import("../modules/servicos-personalizados/pages/precificacao"));
const ServicosCompatibilidades = React.lazy(() => import("../modules/servicos-personalizados/pages/compatibilidades"));
const ServicosElegibilidade = React.lazy(() => import("../modules/servicos-personalizados/pages/elegibilidade"));
const ServicosDistribuicao = React.lazy(() => import("../modules/servicos-personalizados/pages/distribuicao-financeira"));
const ServicosRegras = React.lazy(() => import("../modules/servicos-personalizados/pages/regras-operacionais"));
const ServicosGeografica = React.lazy(() => import("../modules/servicos-personalizados/pages/disponibilidade-geografica"));
const ServicosRelatorios = React.lazy(() => import("../modules/servicos-personalizados/pages/relatorios"));
const ServicosAuditoria = React.lazy(() => import("../modules/servicos-personalizados/pages/auditoria"));

/* ======================================================
   RELATÓRIOS DE MOBILIDADE
====================================================== */
const ControladoriaDashboard = React.lazy(() => import("../modules/controladoria/pages/Dashboard"));
const ControladoriaReceitas = React.lazy(() => import("../modules/controladoria/pages/receitas"));
const ControladoriaDespesas = React.lazy(() => import("../modules/controladoria/pages/despesas"));
const ControladoriaCentrosCusto = React.lazy(() => import("../modules/controladoria/pages/centros-custo"));
const ControladoriaDre = React.lazy(() => import("../modules/controladoria/pages/dre"));
const ControladoriaFluxoCaixa = React.lazy(() => import("../modules/controladoria/pages/fluxo-caixa"));
const ControladoriaIndicadores = React.lazy(() => import("../modules/controladoria/pages/indicadores"));
const ControladoriaRelatorios = React.lazy(() => import("../modules/controladoria/pages/relatorios"));
const ControladoriaConfiguracoes = React.lazy(() => import("../modules/controladoria/pages/configuracoes"));

/* ======================================================
   MOTORISTAS
====================================================== */
const MotoristasDashboard = React.lazy(() => import("../modules/motoristas/pages/Dashboard"));
const MotoristasListagem = React.lazy(() => import("../modules/motoristas/pages/Listagem"));
const NovoMotorista = React.lazy(() => import("../modules/motoristas/pages/criar"));
const EditarMotorista = React.lazy(() => import("../modules/motoristas/pages/editar"));
const VisualizarMotorista = React.lazy(() => import("../modules/motoristas/pages/visualizar"));
const DocumentosObrigatorios = React.lazy(() => import("../modules/motoristas/pages/documentos-obrigatorios"));
const AprovacoesMotoristas = React.lazy(() => import("../modules/motoristas/pages/aprovacoes"));
const AnaliseCadastroMotorista = React.lazy(() => import("../modules/motoristas/pages/aprovacoes/detalhe"));
const CategoriasHabilitadasMotoristas = React.lazy(() => import("../modules/motoristas/pages/categorias-habilitadas"));
const BloqueiosSuspensoesMotoristas = React.lazy(() => import("../modules/motoristas/pages/bloqueios-suspensoes"));
const AvaliacoesMotoristas = React.lazy(() => import("../modules/motoristas/pages/avaliacoes"));
const HistoricoAtividadesMotoristas = React.lazy(() => import("../modules/motoristas/pages/historico-atividades"));
const ConfiguracoesMotoristas = React.lazy(() => import("../modules/motoristas/pages/configuracoes"));

/* ======================================================
   PASSAGEIROS
====================================================== */
const PassageirosDashboard = React.lazy(() => import("../modules/passageiros/pages/Dashboard"));
const PassageirosListagem = React.lazy(() => import("../modules/passageiros/pages/Listagem"));
const NovoPassageiro = React.lazy(() => import("../modules/passageiros/pages/criar"));
const EditarPassageiro = React.lazy(() => import("../modules/passageiros/pages/editar"));
const VisualizarPassageiro = React.lazy(() => import("../modules/passageiros/pages/visualizar"));
const AprovacoesPassageiros = React.lazy(() => import("../modules/passageiros/pages/aprovacoes"));
const AvaliacoesPassageiros = React.lazy(() => import("../modules/passageiros/pages/avaliacoes"));
const CuponsVinculadosPassageiros = React.lazy(() => import("../modules/passageiros/pages/cupons-vinculados"));
const BloqueiosSuspensoesPassageiros = React.lazy(() => import("../modules/passageiros/pages/bloqueios-suspensoes"));
const HistoricoAtividadesPassageiros = React.lazy(() => import("../modules/passageiros/pages/historico-atividades"));
const ConfiguracoesPassageiros = React.lazy(() => import("../modules/passageiros/pages/configuracoes"));

/* ======================================================
   VEÍCULOS
====================================================== */
const VeiculosDashboard = React.lazy(() => import("../modules/veiculos/pages/Dashboard"));
const VeiculosListagem = React.lazy(() => import("../modules/veiculos/pages/Listagem"));
const NovoVeiculo = React.lazy(() => import("../modules/veiculos/pages/criar"));
const EditarVeiculo = React.lazy(() => import("../modules/veiculos/pages/editar"));
const VisualizarVeiculo = React.lazy(() => import("../modules/veiculos/pages/visualizar"));
const AprovacoesVeiculos = React.lazy(() => import("../modules/veiculos/pages/aprovacoes"));
const CategoriasPermitidasVeiculos = React.lazy(() => import("../modules/veiculos/pages/categorias-permitidas"));
const BloqueiosSuspensoesVeiculos = React.lazy(() => import("../modules/veiculos/pages/bloqueios-suspensoes"));
const HistoricoAtividadesVeiculos = React.lazy(() => import("../modules/veiculos/pages/historico-atividades"));
const ConfiguracoesVeiculos = React.lazy(() => import("../modules/veiculos/pages/configuracoes"));

/* ======================================================
   CATEGORIAS
====================================================== */
const CategoriasMain = React.lazy(() => import("../modules/categorias/pages"));
const CriarCategoriaMain = React.lazy(() => import("../modules/categorias/pages/criar-categoria"));
const EditarCategoriaMain = React.lazy(() => import("../modules/categorias/pages/editar-categoria"));
const VisualizarCategoriaMain = React.lazy(() => import("../modules/categorias/pages/visualizar-categoria"));
const ProgressaoMotoristasMain = React.lazy(() => import("../modules/categorias/pages/progressao"));

/* ======================================================
   TARIFAS & PREÇOS
====================================================== */
const TarifasDinamicas = React.lazy(() => import("../modules/tarifas-dinamicas/pages"));
const TarifaBase = React.lazy(() => import("../modules/tarifas-dinamicas/pages/TarifaBase"));
const NovaTarifaDinamica = React.lazy(() => import("../modules/tarifas-dinamicas/pages/Nova"));
const EditarTarifaDinamica = React.lazy(() => import("../modules/tarifas-dinamicas/pages/Editar"));
const VisualizarTarifaDinamica = React.lazy(() => import("../modules/tarifas-dinamicas/pages/Visualizar"));

/* ======================================================
   CERCAS GEOGRÁFICAS
====================================================== */
const CercasDashboard = React.lazy(() => import("../modules/cercas-geograficas/pages/Dashboard"));
const CercasListagem = React.lazy(() => import("../modules/cercas-geograficas/pages/Listagem"));
const NovaCerca = React.lazy(() => import("../modules/cercas-geograficas/pages/criar"));
const EditarCerca = React.lazy(() => import("../modules/cercas-geograficas/pages/editar"));
const VisualizarCerca = React.lazy(() => import("../modules/cercas-geograficas/pages/visualizar"));

/* ======================================================
   CENTRAL DE INTELIGÊNCIA URBANA
====================================================== */
const CiuDashboardUrbano = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/dashboard-urbano"));
const CiuZonasUrbanas = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/zonas-urbanas"));
const CiuZonaUrbanaForm = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/zonas-urbanas/Form"));
const CiuPontosEstrategicos = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/pontos-estrategicos"));
const CiuEventosUrbanos = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/eventos-urbanos"));
const CiuMobilidadeTransito = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/mobilidade-transito"));
const CiuAreasOperacionais = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/areas-operacionais"));
const CiuAreaOperacionalForm = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/areas-operacionais/Form"));
const CiuMapaCalor = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/mapa-calor"));
const CiuInsightsUrbanos = React.lazy(() => import("../modules/central-inteligencia-urbana/pages/insights-urbanos"));

/* ======================================================
   FINANCEIRO
====================================================== */
const FinanceiroDashboard = React.lazy(() => import("../modules/financeiro/pages/Dashboard"));
const FinanceiroReceitas = React.lazy(() => import("../modules/financeiro/pages/receitas"));
const FinanceiroAssinaturas = React.lazy(() => import("../modules/financeiro/pages/assinaturas"));
const FinanceiroDiarias = React.lazy(() => import("../modules/financeiro/pages/diarias"));
const FinanceiroComissoes = React.lazy(() => import("../modules/financeiro/pages/comissoes"));
const FinanceiroRoyalties = React.lazy(() => import("../modules/financeiro/pages/royalties"));
const FinanceiroRepasses = React.lazy(() => import("../modules/financeiro/pages/repasses"));
const FinanceiroExtrato = React.lazy(() => import("../modules/financeiro/pages/extrato"));
const FinanceiroFluxoCaixa = React.lazy(() => import("../modules/financeiro/pages/fluxo-caixa"));
const FinanceiroRelatorios = React.lazy(() => import("../modules/financeiro/pages/relatorios"));
const FinanceiroConfiguracoes = React.lazy(() => import("../modules/financeiro/pages/configuracoes"));
const GestaoOperacionalDashboard = React.lazy(() => import("../modules/gestao-operacional/pages/Dashboard"));
const GestaoOperacionalCarteiras = React.lazy(() => import("../modules/gestao-operacional/pages/carteiras"));
const GestaoOperacionalRepasses = React.lazy(() => import("../modules/gestao-operacional/pages/repasses"));
const GestaoOperacionalSaques = React.lazy(() => import("../modules/gestao-operacional/pages/saques"));
const GestaoOperacionalAssinaturas = React.lazy(() => import("../modules/gestao-operacional/pages/assinaturas"));
const GestaoOperacionalDiarias = React.lazy(() => import("../modules/gestao-operacional/pages/diarias"));
const GestaoOperacionalLiquidacao = React.lazy(() => import("../modules/gestao-operacional/pages/liquidacao"));
const GestaoOperacionalRegrasOperacionais = React.lazy(() => import("../modules/gestao-operacional/pages/regras-operacionais"));
const GestaoOperacionalAuditoria = React.lazy(() => import("../modules/gestao-operacional/pages/auditoria"));

/* ======================================================
   JURÍDICO & CONTRATOS
====================================================== */
const JuridicoDashboard = React.lazy(() => import("../modules/juridico-contratos/pages/Dashboard"));
const JuridicoContratosLista = React.lazy(() => import("../modules/juridico-contratos/pages/contratos"));
const JuridicoLicencasAutorizacoes = React.lazy(() => import("../modules/juridico-contratos/pages/licencas-autorizacoes"));
const JuridicoAssinaturas = React.lazy(() => import("../modules/juridico-contratos/pages/assinaturas"));
const JuridicoDocumentosJuridicos = React.lazy(() => import("../modules/juridico-contratos/pages/documentos-juridicos"));
const JuridicoProcuracoes = React.lazy(() => import("../modules/juridico-contratos/pages/procuracoes"));
const JuridicoTermosPoliticas = React.lazy(() => import("../modules/juridico-contratos/pages/termos-politicas"));
const JuridicoComplianceRede = React.lazy(() => import("../modules/juridico-contratos/pages/compliance-rede"));
const JuridicoPendencias = React.lazy(() => import("../modules/juridico-contratos/pages/pendencias"));
const JuridicoAuditoria = React.lazy(() => import("../modules/juridico-contratos/pages/auditoria"));
const JuridicoConfiguracoes = React.lazy(() => import("../modules/juridico-contratos/pages/configuracoes"));

/* ======================================================
   RECURSOS HUMANOS
====================================================== */
const RHDashboard = React.lazy(() => import("../modules/recursos-humanos/pages/Dashboard"));
const RHFuncionarios = React.lazy(() => import("../modules/recursos-humanos/pages/funcionarios"));
const RHFuncionarioFormulario = React.lazy(() => import("../modules/recursos-humanos/pages/funcionarios/Formulario"));
const RHFuncoesCargos = React.lazy(() => import("../modules/recursos-humanos/pages/funcoes-cargos"));
const RHDepartamentos = React.lazy(() => import("../modules/recursos-humanos/pages/departamentos"));
const RHPermissoes = React.lazy(() => import("../modules/recursos-humanos/pages/permissoes"));
const RHOrganograma = React.lazy(() => import("../modules/recursos-humanos/pages/organograma"));
const RHControleAcessos = React.lazy(() => import("../modules/recursos-humanos/pages/controle-acessos"));
const RHAuditoria = React.lazy(() => import("../modules/recursos-humanos/pages/auditoria"));
const RHConfiguracoes = React.lazy(() => import("../modules/recursos-humanos/pages/configuracoes"));

/* ======================================================
   SEGURANÇA & GESTÃO DE RISCOS
====================================================== */
const SegurancaRiscoDashboard = React.lazy(() => import("../modules/seguranca-risco/pages/Dashboard"));
const SegurancaOcorrencias = React.lazy(() => import("../modules/seguranca-risco/pages/ocorrencias"));
const SegurancaIncidentes = React.lazy(() => import("../modules/seguranca-risco/pages/incidentes"));
const SegurancaMotoristasRisco = React.lazy(() => import("../modules/seguranca-risco/pages/motoristas-risco"));
const SegurancaPassageirosRisco = React.lazy(() => import("../modules/seguranca-risco/pages/passageiros-risco"));
const SegurancaVeiculosRisco = React.lazy(() => import("../modules/seguranca-risco/pages/veiculos-risco"));
const SegurancaFraudes = React.lazy(() => import("../modules/seguranca-risco/pages/fraudes"));
const SegurancaBloqueios = React.lazy(() => import("../modules/seguranca-risco/pages/bloqueios"));
const SegurancaPanico = React.lazy(() => import("../modules/seguranca-risco/pages/panico"));
const SegurancaCentralSeguranca = React.lazy(() => import("../modules/seguranca-risco/pages/central-seguranca"));
const SegurancaMonitoramento = React.lazy(() => import("../modules/seguranca-risco/pages/monitoramento"));
const SegurancaAreasRisco = React.lazy(() => import("../modules/seguranca-risco/pages/areas-risco"));
const SegurancaRegras = React.lazy(() => import("../modules/seguranca-risco/pages/regras"));
const SegurancaRelatorios = React.lazy(() => import("../modules/seguranca-risco/pages/relatorios"));
const SegurancaAuditoria = React.lazy(() => import("../modules/seguranca-risco/pages/auditoria"));
const SegurancaLgpd = React.lazy(() => import("../modules/seguranca-risco/pages/lgpd"));

/* ======================================================
   PAGAMENTOS
====================================================== */
const PagamentosDashboard = React.lazy(() => import("../modules/pagamentos/pages/Dashboard"));
const PagamentosTransacoes = React.lazy(() => import("../modules/pagamentos/pages/transacoes"));
const PagamentosPix = React.lazy(() => import("../modules/pagamentos/pages/pix"));
const PagamentosCartoes = React.lazy(() => import("../modules/pagamentos/pages/cartoes"));
const PagamentosBoletos = React.lazy(() => import("../modules/pagamentos/pages/boletos"));
const PagamentosReembolsos = React.lazy(() => import("../modules/pagamentos/pages/reembolsos"));
const PagamentosFalhas = React.lazy(() => import("../modules/pagamentos/pages/falhas"));
const PagamentosConciliacao = React.lazy(() => import("../modules/pagamentos/pages/conciliacao"));
const PagamentosLogs = React.lazy(() => import("../modules/pagamentos/pages/logs"));
const PagamentosConfiguracoes = React.lazy(() => import("../modules/pagamentos/pages/configuracoes"));

/* ======================================================
   USUÁRIOS ADMINISTRATIVOS
====================================================== */
const UsuariosAdministrativosMain = React.lazy(() => import("../modules/usuarios-administrativos/pages"));
const UsuariosAdministrativosCargos = React.lazy(() => import("../modules/usuarios-administrativos/pages/cargos"));

/* ======================================================
   SITE INSTITUCIONAL
====================================================== */
const SiteInstitucionalDashboard = React.lazy(() => import("../modules/site-institucional/pages/Dashboard"));
const SiteInstitucionalPaginas = React.lazy(() => import("../modules/site-institucional/pages/Paginas"));
const SiteInstitucionalRedes = React.lazy(() => import("../modules/site-institucional/pages/RedesSociais"));
const SiteInstitucionalContato = React.lazy(() => import("../modules/site-institucional/pages/ContatoMenuRodape"));
const SiteInstitucionalMidia = React.lazy(() => import("../modules/site-institucional/pages/Midia"));
const SiteInstitucionalLeads = React.lazy(() => import("../modules/site-institucional/pages/Leads"));
const SiteInstitucionalSeo = React.lazy(() => import("../modules/site-institucional/pages/Seo"));
const SiteInstitucionalPublicacao = React.lazy(() => import("../modules/site-institucional/pages/Publicacao"));

/* ======================================================
   PLATAFORMA & INTEGRAÇÕES
====================================================== */
const PlataformaDashboard = React.lazy(() => import("../modules/plataforma-integracoes/pages/Dashboard"));
const PlataformaAplicativoMobile = React.lazy(() => import("../modules/plataforma-integracoes/pages/aplicativo-mobile"));
const PlataformaIdiomas = React.lazy(() => import("../modules/plataforma-integracoes/pages/idiomas"));
const PlataformaGoogleMaps = React.lazy(() => import("../modules/plataforma-integracoes/pages/google-maps"));
const PlataformaClima = React.lazy(() => import("../modules/plataforma-integracoes/pages/clima"));
const PlataformaEmailCorporativo = React.lazy(() => import("../modules/plataforma-integracoes/pages/email-corporativo"));
const PlataformaWhatsApp = React.lazy(() => import("../modules/plataforma-integracoes/pages/whatsapp"));
const PlataformaGateways = React.lazy(() => import("../modules/plataforma-integracoes/pages/gateways"));
const PlataformaPushFcm = React.lazy(() => import("../modules/plataforma-integracoes/pages/push-fcm"));
const PlataformaRoteamentoFinanceiro = React.lazy(() => import("../modules/plataforma-integracoes/pages/roteamento-financeiro"));
const PlataformaIA = React.lazy(() => import("../modules/plataforma-integracoes/pages/ia"));
const PlataformaWhiteLabel = React.lazy(() => import("../modules/plataforma-integracoes/pages/white-label"));
const PlataformaMonitoramento = React.lazy(() => import("../modules/plataforma-integracoes/pages/monitoramento"));
const PlataformaConfiguracoes = React.lazy(() => import("../modules/plataforma-integracoes/pages/configuracoes"));
const PlataformaAuditoria = React.lazy(() => import("../modules/plataforma-integracoes/pages/auditoria"));
const PlataformaCentralAjudaGlobal = React.lazy(() => import("../modules/plataforma-integracoes/pages/central-ajuda-global"));
const PlataformaInstitucional = React.lazy(() => import("../modules/plataforma-integracoes/pages/institucional"));

/* ======================================================
   CONTABILIDADE (NOVO)
====================================================== */
const ContabDashboard = React.lazy(() => import("../modules/contabilidade/pages/Dashboard"));
const ContabEscritorios = React.lazy(() => import("../modules/contabilidade/pages/escritorios"));
const ContabConvites = React.lazy(() => import("../modules/contabilidade/pages/convites"));
const ContabSolicitacoes = React.lazy(() => import("../modules/contabilidade/pages/solicitacoes"));
const ContabEscritorioFormulario = React.lazy(() => import("../modules/contabilidade/pages/escritorios/Formulario"));
const ContabUsuariosContabeis = React.lazy(() => import("../modules/contabilidade/pages/usuarios-contabeis"));
const ContabDocumentos = React.lazy(() => import("../modules/contabilidade/pages/documentos"));
const ContabObrigacoesFiscais = React.lazy(() => import("../modules/contabilidade/pages/obrigacoes-fiscais"));
const ContabFolhaPagamento = React.lazy(() => import("../modules/contabilidade/pages/folha-pagamento"));
const ContabRelatorios = React.lazy(() => import("../modules/contabilidade/pages/relatorios"));
const ContabAuditoria = React.lazy(() => import("../modules/contabilidade/pages/auditoria"));
const ContabConfiguracoes = React.lazy(() => import("../modules/contabilidade/pages/configuracoes"));

/* ======================================================
   CIDADES
====================================================== */
const MapaCalor = React.lazy(() => import("../modules/mapa-calor/pages"));

/* ======================================================
   MARKETING & PROMOÇÕES
====================================================== */
const MarketingDashboard = React.lazy(() => import("../modules/cupons/pages/Dashboard"));
const MarketingCampanhas = React.lazy(() => import("../modules/cupons/pages/campanhas"));
const MarketingCupons = React.lazy(() => import("../modules/cupons/pages/cupons"));
const MarketingCashback = React.lazy(() => import("../modules/cupons/pages/cashback"));
const MarketingFidelidade = React.lazy(() => import("../modules/cupons/pages/fidelidade"));
const MarketingIndiqueGanhe = React.lazy(() => import("../modules/cupons/pages/indique-e-ganhe"));
const MarketingPromocoesAutomaticas = React.lazy(() => import("../modules/cupons/pages/promocoes-automaticas"));
const MarketingBonusMotoristas = React.lazy(() => import("../modules/cupons/pages/bonus-motoristas"));
const MarketingSegmentacao = React.lazy(() => import("../modules/cupons/pages/segmentacao"));
const MarketingCalendario = React.lazy(() => import("../modules/cupons/pages/calendario"));
const MarketingRelatorios = React.lazy(() => import("../modules/cupons/pages/relatorios"));
const MarketingAuditoria = React.lazy(() => import("../modules/cupons/pages/auditoria"));

/* ======================================================
   MARKETPLACE
====================================================== */
const MarketplaceDashboard = React.lazy(() => import("../modules/marketplace/pages/Dashboard"));
const MarketplaceProdutos = React.lazy(() => import("../modules/marketplace/pages/produtos"));
const MarketplaceServicos = React.lazy(() => import("../modules/marketplace/pages/servicos"));
const MarketplaceParceiros = React.lazy(() => import("../modules/marketplace/pages/parceiros"));
const MarketplaceBeneficios = React.lazy(() => import("../modules/marketplace/pages/beneficios"));
const MarketplaceConvenios = React.lazy(() => import("../modules/marketplace/pages/convenios"));
const MarketplaceSeguros = React.lazy(() => import("../modules/marketplace/pages/seguros"));
const MarketplaceCursos = React.lazy(() => import("../modules/marketplace/pages/cursos"));
const MarketplaceAssinaturas = React.lazy(() => import("../modules/marketplace/pages/assinaturas"));
const MarketplaceOfertas = React.lazy(() => import("../modules/marketplace/pages/ofertas"));
const MarketplacePedidos = React.lazy(() => import("../modules/marketplace/pages/pedidos"));
const MarketplaceComissoes = React.lazy(() => import("../modules/marketplace/pages/comissoes"));
const MarketplaceRelatorios = React.lazy(() => import("../modules/marketplace/pages/relatorios"));
const MarketplaceAuditoria = React.lazy(() => import("../modules/marketplace/pages/auditoria"));

/* ======================================================
   CENTRAL DE DESPACHO
====================================================== */
const CentralDespachoDashboard = React.lazy(() => import("../modules/central-despacho/pages/Dashboard"));
const CentralDespachoMetodos = React.lazy(() => import("../modules/central-despacho/pages/metodos"));
const CentralDespachoCategorias = React.lazy(() => import("../modules/central-despacho/pages/categorias"));
const CentralDespachoRaio = React.lazy(() => import("../modules/central-despacho/pages/raio"));
const CentralDespachoExcecoes = React.lazy(() => import("../modules/central-despacho/pages/excecoes"));
const CentralDespachoModelos = React.lazy(() => import("../modules/central-despacho/pages/modelos"));
const CentralDespachoConfiguracoes = React.lazy(() => import("../modules/central-despacho/pages/configuracoes"));

/* ======================================================
   CENTRAL DE COMUNICAÇÃO
====================================================== */
const CentralComunicacaoDashboard = React.lazy(() => import("../modules/central-comunicacao/pages/Dashboard"));
const CentralComunicacaoConversas = React.lazy(() => import("../modules/central-comunicacao/pages/conversas"));
const CentralComunicacaoGrupos = React.lazy(() => import("../modules/central-comunicacao/pages/grupos"));
const CentralComunicacaoComunicados = React.lazy(() => import("../modules/central-comunicacao/pages/comunicados"));
const CentralComunicacaoArquivos = React.lazy(() => import("../modules/central-comunicacao/pages/arquivos"));
const CentralComunicacaoHistorico = React.lazy(() => import("../modules/central-comunicacao/pages/historico"));
const CentralComunicacaoConfiguracoes = React.lazy(() => import("../modules/central-comunicacao/pages/configuracoes"));

/* ======================================================
   CENTRAL DE SUPORTE
====================================================== */
const CentralSuporteDashboard = React.lazy(() => import("../modules/central-suporte/pages/Dashboard"));
const CentralSuporteChamados = React.lazy(() => import("../modules/central-suporte/pages/chamados"));
const CentralSuporteSolicitacoes = React.lazy(() => import("../modules/central-suporte/pages/solicitacoes"));
const CentralSuporteIncidentes = React.lazy(() => import("../modules/central-suporte/pages/incidentes"));
const CentralSuporteSla = React.lazy(() => import("../modules/central-suporte/pages/sla"));
const CentralSuporteEquipes = React.lazy(() => import("../modules/central-suporte/pages/equipes"));
const CentralSuporteBaseConhecimento = React.lazy(() => import("../modules/central-suporte/pages/base-conhecimento"));
const CentralSuporteFaq = React.lazy(() => import("../modules/central-suporte/pages/faq"));
const CentralSuporteAjudaMotorista = React.lazy(() => import("../modules/central-suporte/pages/central-ajuda-motorista"));
const CentralSuporteCategoriasReclamacao = React.lazy(() => import("../modules/central-suporte/pages/categorias-reclamacao"));
const CentralSuporteObjetosPerdidos = React.lazy(() => import("../modules/central-suporte/pages/objetos-perdidos"));
const CentralSuporteCategoriasObjetoPerdido = React.lazy(() => import("../modules/central-suporte/pages/categorias-objeto-perdido"));
const CentralSuporteRelatorios = React.lazy(() => import("../modules/central-suporte/pages/relatorios"));
const CentralSuporteAuditoria = React.lazy(() => import("../modules/central-suporte/pages/auditoria"));

/* ======================================================
   IA & INSIGHTS
====================================================== */
const IaInsightsDashboard = React.lazy(() => import("../modules/ia-insights/pages/Dashboard"));
const IaInsightsOperacionais = React.lazy(() => import("../modules/ia-insights/pages/operacionais"));
const IaInsightsFinanceiros = React.lazy(() => import("../modules/ia-insights/pages/financeiros"));
const IaInsightsComerciais = React.lazy(() => import("../modules/ia-insights/pages/comerciais"));
const IaInsightsMotoristas = React.lazy(() => import("../modules/ia-insights/pages/motoristas"));
const IaInsightsPassageiros = React.lazy(() => import("../modules/ia-insights/pages/passageiros"));
const IaInsightsJuridicos = React.lazy(() => import("../modules/ia-insights/pages/juridicos"));
const IaInsightsAlertas = React.lazy(() => import("../modules/ia-insights/pages/alertas"));
const IaInsightsOportunidades = React.lazy(() => import("../modules/ia-insights/pages/oportunidades"));
const IaInsightsConfiguracoes = React.lazy(() => import("../modules/ia-insights/pages/configuracoes"));

/* ======================================================
   CENTRAL DE NOTIFICAÇÕES
====================================================== */
const CentralNotifDashboard = React.lazy(() => import("../modules/central-notificacoes/pages/Dashboard"));
const CentralNotifNova = React.lazy(() => import("../modules/central-notificacoes/pages/nova"));
const CentralNotifAgendamentos = React.lazy(() => import("../modules/central-notificacoes/pages/agendamentos"));
const CentralNotifHistorico = React.lazy(() => import("../modules/central-notificacoes/pages/historico"));
const CentralNotifModelos = React.lazy(() => import("../modules/central-notificacoes/pages/modelos"));
const CentralNotifSegmentacoes = React.lazy(() => import("../modules/central-notificacoes/pages/segmentacoes"));
const CentralNotifConfiguracoes = React.lazy(() => import("../modules/central-notificacoes/pages/configuracoes"));

/* ======================================================
   CORPORATIVO (ex-Multi-Empresa)
====================================================== */
const CorporativoDashboard = React.lazy(() => import("../modules/multi-empresa/pages/Dashboard"));
const CorporativoEmpresas = React.lazy(() => import("../modules/multi-empresa/pages/empresas"));
const CorporativoContratos = React.lazy(() => import("../modules/multi-empresa/pages/contratos"));
const CorporativoFuncionarios = React.lazy(() => import("../modules/multi-empresa/pages/funcionarios"));
const CorporativoCentrosCusto = React.lazy(() => import("../modules/multi-empresa/pages/centros-custo"));
const CorporativoRegrasUtilizacao = React.lazy(() => import("../modules/multi-empresa/pages/regras-utilizacao"));
const CorporativoSolicitacoes = React.lazy(() => import("../modules/multi-empresa/pages/solicitacoes"));
const CorporativoCorridasCorporativas = React.lazy(() => import("../modules/multi-empresa/pages/corridas-corporativas"));
const CorporativoFaturamento = React.lazy(() => import("../modules/multi-empresa/pages/faturamento"));
const CorporativoRelatorios = React.lazy(() => import("../modules/multi-empresa/pages/relatorios"));
const CorporativoAuditoria = React.lazy(() => import("../modules/multi-empresa/pages/auditoria"));


/* ======================================================
   ANALYTICS
====================================================== */
const AnalyticsDashboard = React.lazy(() => import("../modules/analytics/pages/Dashboard"));
const AnalyticsOperacional = React.lazy(() => import("../modules/analytics/pages/operacional"));
const AnalyticsIa = React.lazy(() => import("../modules/analytics/pages/ia"));
const AnalyticsFinanceiro = React.lazy(() => import("../modules/analytics/pages/financeiro"));
const AnalyticsCorridas = React.lazy(() => import("../modules/analytics/pages/corridas"));
const AnalyticsMotoristas = React.lazy(() => import("../modules/analytics/pages/motoristas"));
const AnalyticsPassageiros = React.lazy(() => import("../modules/analytics/pages/passageiros"));
const AnalyticsFranquias = React.lazy(() => import("../modules/analytics/pages/franquias"));
const AnalyticsCorporativo = React.lazy(() => import("../modules/analytics/pages/corporativo"));
const AnalyticsMarketing = React.lazy(() => import("../modules/analytics/pages/marketing"));
const AnalyticsMarketplace = React.lazy(() => import("../modules/analytics/pages/marketplace"));
const AnalyticsServicosPersonalizados = React.lazy(() => import("../modules/analytics/pages/servicos-personalizados"));
const AnalyticsSeguranca = React.lazy(() => import("../modules/analytics/pages/seguranca"));
const AnalyticsGeografico = React.lazy(() => import("../modules/analytics/pages/geografico"));
const AnalyticsComparativos = React.lazy(() => import("../modules/analytics/pages/comparativos"));
const AnalyticsConstrutorDashboards = React.lazy(() => import("../modules/analytics/pages/construtor-dashboards"));
const AnalyticsExportacoes = React.lazy(() => import("../modules/analytics/pages/exportacoes"));
const AnalyticsAuditoria = React.lazy(() => import("../modules/analytics/pages/auditoria"));

// GATE 7.2 · Portal Contábil (escritório de contabilidade — role CONTADOR)
const PortalContabilApp = React.lazy(() => import("../modules/portal-contabil/PortalContabilApp"));
const PortalDashboard = React.lazy(() => import("../modules/portal-contabil/pages/Dashboard"));
const PortalConvite = React.lazy(() => import("../modules/portal-contabil/pages/Convite"));
const PortalMinhasFranquias = React.lazy(() => import("../modules/portal-contabil/pages/MinhasFranquias"));
const PortalFinanceiro = React.lazy(() => import("../modules/portal-contabil/pages/Financeiro"));
const PortalDocumentos = React.lazy(() => import("../modules/portal-contabil/pages/Documentos"));
const PortalSolicitacoes = React.lazy(() => import("../modules/portal-contabil/pages/Solicitacoes"));
const PortalPacotes = React.lazy(() => import("../modules/portal-contabil/pages/Pacotes"));
const PortalExportacoes = React.lazy(() => import("../modules/portal-contabil/pages/Exportacoes"));
const PortalAuditoria = React.lazy(() => import("../modules/portal-contabil/pages/Auditoria"));


// Espelha CENTRAL_ATENDIMENTO_ROLES (backend/src/roles/roles.enum.ts) — quem
// pode operar a Central de Atendimento. MASTER_ADMIN/SUPER_ADMIN entram via
// ADMIN_ROLES dentro do ModuleRoute; listados aqui só por clareza/paridade 1:1
// com o array do backend.
const CENTRAL_ATENDIMENTO_ROLES = ["MASTER_ADMIN", "SUPER_ADMIN", "TENANT_ADMIN", "MANAGER", "SUPPORT_ADMIN", "ATTENDANT"];

// Espelha CENTRAL_COMUNICACAO_ROLES (backend/src/roles/roles.enum.ts) — Gate
// de Auditoria da Central de Comunicação (2026-09, achado ALTO: nenhuma das 7
// rotas tinha enforcement real, só a Sidebar escondia o link).
const CENTRAL_COMUNICACAO_ROLES = ["MASTER_ADMIN", "SUPER_ADMIN", "FINANCIAL_ADMIN", "SUPPORT_ADMIN", "AUDITOR_ADMIN", "TENANT_ADMIN", "MANAGER", "FRANCHISEE", "ATTENDANT"];

/* ======================================================
   ROTAS
====================================================== */
const RouteFallback: React.FC = () => (
  <div className="flex h-screen items-center justify-center bg-neutral-950 text-sm text-neutral-500">Carregando…</div>
);

const Router: React.FC = () => {
  return (
    <React.Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Rota pública */}
        <Route path="/login" element={<LoginPage />} />
  
        {/* ===== GATE 7.2 · PORTAL CONTÁBIL (experiência própria do escritório — role CONTADOR) ===== */}
        <Route path="/portal-contabil" element={<PortalContabilApp />}>
          <Route index element={<PortalDashboard />} />
          <Route path="convite" element={<PortalConvite />} />
          <Route path="franquias" element={<PortalMinhasFranquias />} />
          <Route path="financeiro" element={<PortalFinanceiro />} />
          <Route path="documentos" element={<PortalDocumentos />} />
          <Route path="solicitacoes" element={<PortalSolicitacoes />} />
          <Route path="pacotes" element={<PortalPacotes />} />
          <Route path="exportacoes" element={<PortalExportacoes />} />
          <Route path="auditoria" element={<PortalAuditoria />} />
        </Route>
  
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <App />
            </ProtectedRoute>
          }
        >
          {/* Redirecionamento padrão */}
          <Route index element={<Navigate to="dashboard-corporativo" />} />
  
          {/* ===== DASHBOARD ===== */}
          <Route path="dashboard-corporativo" element={<ModuloLiberadoRoute moduleId="dashboard-corporativo"><DashboardCorporativo /></ModuloLiberadoRoute>} />
  
          {/* ===== CENTRAL OPERACIONAL LIVE ===== */}
          <Route path="central-operacional-live" element={<CentralOperacionalLive />} />
  
          {/* ===== CORRIDAS ===== */}
          <Route path="corridas-tempo-real" element={<CorridasDashboard />} />
          <Route path="corridas-tempo-real/lista" element={<CorridasListagem />} />
          <Route path="corridas-tempo-real/ao-vivo" element={<CorridasTempoRealAoVivo />} />
          <Route path="corridas-tempo-real/agendadas" element={<CorridasAgendadas />} />
          <Route path="corridas-tempo-real/canceladas" element={<CorridasCanceladasPage />} />
          <Route path="corridas-tempo-real/monitoramento" element={<CentralMonitoramento />} />
          <Route path="corridas-tempo-real/ocorrencias" element={<CorridasOcorrencias />} />
          <Route path="corridas-tempo-real/historico" element={<CorridasHistorico />} />
          <Route path="corridas-tempo-real/corrida/:id" element={<DetalheCorrida />} />
          <Route path="corridas-tempo-real/configuracoes" element={<CorridasConfiguracoes />} />
  
          {/* ===== EXPANSÃO & VENDAS ===== */}
          <Route path="franquias" element={<ListagemFranquias />} />
          {/* Minha Marca: layout único (estado e barra de salvar compartilhados) + subpáginas em pílulas */}
          <Route path="minha-marca" element={<MinhaMarcaLayout />}>
            <Route index element={<MinhaMarcaVisaoGeral />} />
            <Route path="identidade" element={<MinhaMarcaIdentidade />} />
            <Route path="imagens" element={<MinhaMarcaImagens />} />
            <Route path="cores" element={<MinhaMarcaCores />} />
            <Route path="tipografia" element={<MinhaMarcaTipografia />} />
            <Route path="painel" element={<MinhaMarcaPainel />} />
            <Route path="historico" element={<MinhaMarcaHistorico />} />
          </Route>
          <Route path="franquias/novo" element={<CadastroFranquia key="novo" />} />
          <Route path="franquias/:id" element={<DetalhesFranquia />} />
          <Route path="franquias/:id/editar" element={<CadastroFranquia key="editar" />} />
  
          {/* ===== CENTRAL DE ATENDIMENTO ===== */}
          {/* GATE 7 (A-M4) — ModuleRoute replica no cliente o RBAC + enabledModules
              + permissões de usuário já reais no backend (ModuleAccessGuard);
              aqui é só a última milha: nunca deixar a tela chegar a montar/chamar
              a API pra quem não tem acesso — URL direta, refresh e deep link
              caem todos no mesmo Navigate fail-closed. */}
          <Route path="central-atendimento" element={
            <ModuleRoute moduleId="central-atendimento" allowedRoles={CENTRAL_ATENDIMENTO_ROLES}><CentralAtendimentoDashboard /></ModuleRoute>
          } />
          <Route path="central-atendimento/nova-solicitacao" element={
            <ModuleRoute moduleId="central-atendimento" allowedRoles={CENTRAL_ATENDIMENTO_ROLES}><CANovaSolicitacao /></ModuleRoute>
          } />
          <Route path="central-atendimento/em-atendimento" element={
            <ModuleRoute moduleId="central-atendimento" allowedRoles={CENTRAL_ATENDIMENTO_ROLES}><CAEmAtendimento /></ModuleRoute>
          } />
          <Route path="central-atendimento/agendadas" element={
            <ModuleRoute moduleId="central-atendimento" allowedRoles={CENTRAL_ATENDIMENTO_ROLES}><CAAgendadas /></ModuleRoute>
          } />
          <Route path="central-atendimento/clientes-frequentes" element={
            <ModuleRoute moduleId="central-atendimento" allowedRoles={CENTRAL_ATENDIMENTO_ROLES}><CAClientesFrequentes /></ModuleRoute>
          } />
          <Route path="central-atendimento/historico" element={
            <ModuleRoute moduleId="central-atendimento" allowedRoles={CENTRAL_ATENDIMENTO_ROLES}><CAHistorico /></ModuleRoute>
          } />
          <Route path="central-atendimento/configuracoes" element={
            <ModuleRoute moduleId="central-atendimento" allowedRoles={CENTRAL_ATENDIMENTO_ROLES}><CAConfiguracoes /></ModuleRoute>
          } />
  
          {/* ===== SERVIÇOS PERSONALIZADOS ===== */}
          <Route path="servicos-personalizados" element={<ServicosDashboard />} />
          <Route path="servicos-personalizados/servicos" element={<ServicosLista />} />
          <Route path="servicos-personalizados/servicos/novo" element={<ServicoFormPage />} />
          <Route path="servicos-personalizados/servicos/:id" element={<ServicoFormPage />} />
          <Route path="servicos-personalizados/categorias" element={<ServicosCategorias />} />
          <Route path="servicos-personalizados/templates" element={<ServicosTemplates />} />
          <Route path="servicos-personalizados/precificacao" element={<ServicosPrecificacao />} />
          <Route path="servicos-personalizados/compatibilidades" element={<ServicosCompatibilidades />} />
          <Route path="servicos-personalizados/elegibilidade" element={<ServicosElegibilidade />} />
          <Route path="servicos-personalizados/distribuicao-financeira" element={<ServicosDistribuicao />} />
          <Route path="servicos-personalizados/regras-operacionais" element={<ServicosRegras />} />
          <Route path="servicos-personalizados/disponibilidade-geografica" element={<ServicosGeografica />} />
          <Route path="servicos-personalizados/relatorios" element={<ServicosRelatorios />} />
          <Route path="servicos-personalizados/auditoria" element={<ServicosAuditoria />} />
  
          {/* ===== RELATÓRIOS DE MOBILIDADE ===== */}
          <Route path="controladoria" element={<ControladoriaDashboard />} />
          <Route path="controladoria/receitas" element={<ControladoriaReceitas />} />
          <Route path="controladoria/despesas" element={<ControladoriaDespesas />} />
          <Route path="controladoria/centros-custo" element={<ControladoriaCentrosCusto />} />
          <Route path="controladoria/dre" element={<ControladoriaDre />} />
          <Route path="controladoria/fluxo-caixa" element={<ControladoriaFluxoCaixa />} />
          <Route path="controladoria/indicadores" element={<ControladoriaIndicadores />} />
          <Route path="controladoria/relatorios" element={<ControladoriaRelatorios />} />
          <Route path="controladoria/configuracoes" element={<ControladoriaConfiguracoes />} />
  
          {/* ===== MOTORISTAS ===== */}
          <Route path="motoristas" element={<MotoristasDashboard />} />
          <Route path="motoristas/lista" element={<MotoristasListagem />} />
          <Route path="motoristas/novo" element={<NovoMotorista />} />
          <Route path="motoristas/documentos-obrigatorios" element={<DocumentosObrigatorios />} />
          <Route path="motoristas/aprovacoes" element={<AprovacoesMotoristas />} />
          <Route path="motoristas/aprovacoes/:id" element={<AnaliseCadastroMotorista />} />
          <Route path="motoristas/categorias-habilitadas" element={<CategoriasHabilitadasMotoristas />} />
          <Route path="motoristas/bloqueios-suspensoes" element={<BloqueiosSuspensoesMotoristas />} />
          <Route path="motoristas/avaliacoes" element={<AvaliacoesMotoristas />} />
          <Route path="motoristas/historico-atividades" element={<HistoricoAtividadesMotoristas />} />
          <Route path="motoristas/configuracoes" element={<ConfiguracoesMotoristas />} />
          <Route path="motoristas/:id" element={<VisualizarMotorista />} />
          <Route path="motoristas/:id/editar" element={<EditarMotorista />} />
  
          {/* ===== PASSAGEIROS ===== */}
          <Route path="passageiros" element={<PassageirosDashboard />} />
          <Route path="passageiros/lista" element={<PassageirosListagem />} />
          <Route path="passageiros/novo" element={<NovoPassageiro />} />
          <Route path="passageiros/aprovacoes" element={<AprovacoesPassageiros />} />
          <Route path="passageiros/avaliacoes" element={<AvaliacoesPassageiros />} />
          <Route path="passageiros/cupons-vinculados" element={<CuponsVinculadosPassageiros />} />
          <Route path="passageiros/bloqueios-suspensoes" element={<BloqueiosSuspensoesPassageiros />} />
          <Route path="passageiros/historico-atividades" element={<HistoricoAtividadesPassageiros />} />
          <Route path="passageiros/configuracoes" element={<ConfiguracoesPassageiros />} />
          <Route path="passageiros/:id" element={<VisualizarPassageiro />} />
          <Route path="passageiros/:id/editar" element={<EditarPassageiro />} />
  
          {/* ===== VEÍCULOS ===== */}
          <Route path="veiculos" element={<VeiculosDashboard />} />
          <Route path="veiculos/lista" element={<VeiculosListagem />} />
          <Route path="veiculos/novo" element={<NovoVeiculo />} />
          <Route path="veiculos/aprovacoes" element={<AprovacoesVeiculos />} />
          <Route path="veiculos/categorias-permitidas" element={<CategoriasPermitidasVeiculos />} />
          <Route path="veiculos/bloqueios-suspensoes" element={<BloqueiosSuspensoesVeiculos />} />
          <Route path="veiculos/historico-atividades" element={<HistoricoAtividadesVeiculos />} />
          <Route path="veiculos/configuracoes" element={<ConfiguracoesVeiculos />} />
          <Route path="veiculos/:id" element={<VisualizarVeiculo />} />
          <Route path="veiculos/:id/editar" element={<EditarVeiculo />} />
  
          {/* ===== CATEGORIAS ===== */}
          <Route path="categorias" element={<CategoriasMain />} />
          <Route path="categorias/novo" element={<CriarCategoriaMain />} />
          <Route path="categorias/progressao" element={<ProgressaoMotoristasMain />} />
          <Route path="categorias/:id" element={<VisualizarCategoriaMain />} />
          <Route path="categorias/:id/editar" element={<EditarCategoriaMain />} />
  
          {/* ===== TARIFAS & PREÇOS ===== */}
          <Route path="tarifas-dinamicas" element={<TarifasDinamicas />} />
          <Route path="tarifas-dinamicas/tarifa-base" element={<TarifaBase />} />
          <Route path="tarifas-dinamicas/novo" element={<NovaTarifaDinamica />} />
          <Route path="tarifas-dinamicas/:id" element={<VisualizarTarifaDinamica />} />
          <Route path="tarifas-dinamicas/:id/editar" element={<EditarTarifaDinamica />} />
  
          {/* ===== CERCAS GEOGRÁFICAS ===== */}
          <Route path="cercas-geograficas" element={<CercasDashboard />} />
          <Route path="cercas-geograficas/listagem" element={<CercasListagem />} />
          <Route path="cercas-geograficas/novo" element={<NovaCerca />} />
          <Route path="cercas-geograficas/:id" element={<VisualizarCerca />} />
          <Route path="cercas-geograficas/:id/editar" element={<EditarCerca />} />
  
          {/* ===== CENTRAL DE INTELIGÊNCIA URBANA ===== */}
          <Route path="central-inteligencia-urbana" element={<CiuDashboardUrbano />} />
          <Route path="central-inteligencia-urbana/zonas-urbanas" element={<CiuZonasUrbanas />} />
          <Route path="central-inteligencia-urbana/zonas-urbanas/novo" element={<CiuZonaUrbanaForm />} />
          <Route path="central-inteligencia-urbana/zonas-urbanas/:id/editar" element={<CiuZonaUrbanaForm />} />
          <Route path="central-inteligencia-urbana/pontos-estrategicos" element={<CiuPontosEstrategicos />} />
          <Route path="central-inteligencia-urbana/eventos-urbanos" element={<CiuEventosUrbanos />} />
          <Route path="central-inteligencia-urbana/mobilidade-transito" element={<CiuMobilidadeTransito />} />
          <Route path="central-inteligencia-urbana/areas-operacionais" element={<CiuAreasOperacionais />} />
          <Route path="central-inteligencia-urbana/areas-operacionais/novo" element={<CiuAreaOperacionalForm />} />
          <Route path="central-inteligencia-urbana/areas-operacionais/:id/editar" element={<CiuAreaOperacionalForm />} />
          <Route path="central-inteligencia-urbana/mapa-calor" element={<CiuMapaCalor />} />
          <Route path="central-inteligencia-urbana/insights-urbanos" element={<CiuInsightsUrbanos />} />
  
          {/* ===== FINANCEIRO ===== */}
          <Route path="financeiro" element={<FinanceiroDashboard />} />
          <Route path="financeiro/receitas" element={<FinanceiroReceitas />} />
          <Route path="financeiro/assinaturas" element={<FinanceiroAssinaturas />} />
          <Route path="financeiro/diarias" element={<FinanceiroDiarias />} />
          <Route path="financeiro/comissoes" element={<FinanceiroComissoes />} />
          <Route path="financeiro/royalties" element={<FinanceiroRoyalties />} />
          <Route path="financeiro/repasses" element={<FinanceiroRepasses />} />
          <Route path="financeiro/extrato" element={<FinanceiroExtrato />} />
          <Route path="financeiro/fluxo-caixa" element={<FinanceiroFluxoCaixa />} />
          <Route path="financeiro/relatorios" element={<FinanceiroRelatorios />} />
          <Route path="gestao-operacional" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalDashboard /></ModuloLiberadoRoute>} />
          <Route path="gestao-operacional/carteiras" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalCarteiras /></ModuloLiberadoRoute>} />
          <Route path="gestao-operacional/repasses" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalRepasses /></ModuloLiberadoRoute>} />
          <Route path="gestao-operacional/saques" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalSaques /></ModuloLiberadoRoute>} />
          <Route path="gestao-operacional/assinaturas" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalAssinaturas /></ModuloLiberadoRoute>} />
          <Route path="gestao-operacional/diarias" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalDiarias /></ModuloLiberadoRoute>} />
          <Route path="gestao-operacional/liquidacao" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalLiquidacao /></ModuloLiberadoRoute>} />
          <Route path="gestao-operacional/regras-operacionais" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalRegrasOperacionais /></ModuloLiberadoRoute>} />
          <Route path="gestao-operacional/auditoria" element={<ModuloLiberadoRoute moduleId="gestao-operacional"><GestaoOperacionalAuditoria /></ModuloLiberadoRoute>} />
          <Route path="financeiro/configuracoes" element={<FinanceiroConfiguracoes />} />
  
          {/* ===== JURÍDICO & CONTRATOS ===== */}
          <Route path="juridico-contratos" element={<JuridicoDashboard />} />
          <Route path="juridico-contratos/contratos" element={<JuridicoContratosLista />} />
          <Route path="juridico-contratos/licencas-autorizacoes" element={<JuridicoLicencasAutorizacoes />} />
          <Route path="juridico-contratos/assinaturas" element={<JuridicoAssinaturas />} />
          <Route path="juridico-contratos/documentos-juridicos" element={<JuridicoDocumentosJuridicos />} />
          <Route path="juridico-contratos/procuracoes" element={<JuridicoProcuracoes />} />
          <Route path="juridico-contratos/termos-politicas" element={<JuridicoTermosPoliticas />} />
          <Route path="juridico-contratos/compliance-rede" element={<JuridicoComplianceRede />} />
          <Route path="juridico-contratos/pendencias" element={<JuridicoPendencias />} />
          <Route path="juridico-contratos/auditoria" element={<JuridicoAuditoria />} />
          <Route path="juridico-contratos/configuracoes" element={<JuridicoConfiguracoes />} />
  
          {/* ===== RECURSOS HUMANOS ===== */}
          <Route path="recursos-humanos" element={<RHDashboard />} />
          <Route path="recursos-humanos/funcionarios" element={<RHFuncionarios />} />
          <Route path="recursos-humanos/funcionarios/novo" element={<RHFuncionarioFormulario modo="novo" />} />
          <Route path="recursos-humanos/funcionarios/:id" element={<RHFuncionarioFormulario modo="visualizar" />} />
          <Route path="recursos-humanos/funcionarios/:id/editar" element={<RHFuncionarioFormulario modo="editar" />} />
          <Route path="recursos-humanos/funcoes-cargos" element={<RHFuncoesCargos />} />
          <Route path="recursos-humanos/departamentos" element={<RHDepartamentos />} />
          <Route path="recursos-humanos/permissoes" element={<RHPermissoes />} />
          <Route path="recursos-humanos/organograma" element={<RHOrganograma />} />
          <Route path="recursos-humanos/controle-acessos" element={<RHControleAcessos />} />
          <Route path="recursos-humanos/auditoria" element={<RHAuditoria />} />
          <Route path="recursos-humanos/configuracoes" element={<RHConfiguracoes />} />
  
          {/* ===== SEGURANÇA & GESTÃO DE RISCOS ===== */}
          <Route path="seguranca-risco" element={<SegurancaRiscoDashboard />} />
          <Route path="seguranca-risco/ocorrencias" element={<SegurancaOcorrencias />} />
          <Route path="seguranca-risco/incidentes" element={<SegurancaIncidentes />} />
          <Route path="seguranca-risco/motoristas-risco" element={<SegurancaMotoristasRisco />} />
          <Route path="seguranca-risco/passageiros-risco" element={<SegurancaPassageirosRisco />} />
          <Route path="seguranca-risco/veiculos-risco" element={<SegurancaVeiculosRisco />} />
          <Route path="seguranca-risco/fraudes" element={<SegurancaFraudes />} />
          <Route path="seguranca-risco/bloqueios" element={<SegurancaBloqueios />} />
          <Route path="seguranca-risco/panico" element={<SegurancaPanico />} />
          <Route path="seguranca-risco/central-seguranca" element={<SegurancaCentralSeguranca />} />
          <Route path="seguranca-risco/monitoramento" element={<SegurancaMonitoramento />} />
          <Route path="seguranca-risco/areas-risco" element={<SegurancaAreasRisco />} />
          <Route path="seguranca-risco/regras" element={<SegurancaRegras />} />
          <Route path="seguranca-risco/relatorios" element={<SegurancaRelatorios />} />
          <Route path="seguranca-risco/auditoria" element={<SegurancaAuditoria />} />
          <Route path="seguranca-risco/lgpd" element={<SegurancaLgpd />} />
  
          {/* ===== PAGAMENTOS ===== */}
          <Route path="pagamentos" element={<PagamentosDashboard />} />
          <Route path="pagamentos/transacoes" element={<PagamentosTransacoes />} />
          <Route path="pagamentos/pix" element={<PagamentosPix />} />
          <Route path="pagamentos/cartoes" element={<PagamentosCartoes />} />
          <Route path="pagamentos/boletos" element={<PagamentosBoletos />} />
          <Route path="pagamentos/reembolsos" element={<PagamentosReembolsos />} />
          <Route path="pagamentos/falhas" element={<PagamentosFalhas />} />
          <Route path="pagamentos/conciliacao" element={<PagamentosConciliacao />} />
          <Route path="pagamentos/logs" element={<PagamentosLogs />} />
          <Route path="pagamentos/configuracoes" element={<PagamentosConfiguracoes />} />
  
          {/* ===== USUÁRIOS ADMINISTRATIVOS ===== */}
          <Route path="usuarios-administrativos" element={<UsuariosAdministrativosMain />} />
          <Route path="usuarios-administrativos/cargos" element={<UsuariosAdministrativosCargos />} />

          {/* ===== SITE INSTITUCIONAL (exclusivo da Matriz) ===== */}
          <Route path="site-institucional" element={<SiteInstitucionalDashboard />} />
          <Route path="site-institucional/paginas" element={<SiteInstitucionalPaginas />} />
          <Route path="site-institucional/redes-sociais" element={<SiteInstitucionalRedes />} />
          <Route path="site-institucional/contato-menu-rodape" element={<SiteInstitucionalContato />} />
          <Route path="site-institucional/midia" element={<SiteInstitucionalMidia />} />
          <Route path="site-institucional/leads" element={<SiteInstitucionalLeads />} />
          <Route path="site-institucional/seo" element={<SiteInstitucionalSeo />} />
          <Route path="site-institucional/publicacao" element={<SiteInstitucionalPublicacao />} />

          {/* ===== PLATAFORMA & INTEGRAÇÕES ===== */}
          <Route path="plataforma-integracoes" element={<PlataformaRoute><PlataformaDashboard /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/aplicativo-mobile" element={<PlataformaRoute><PlataformaAplicativoMobile /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/idiomas" element={<PlataformaRoute><PlataformaIdiomas /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/google-maps" element={<PlataformaRoute><PlataformaGoogleMaps /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/clima" element={<PlataformaRoute><PlataformaClima /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/email-corporativo" element={<PlataformaRoute><PlataformaEmailCorporativo /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/whatsapp" element={<PlataformaRoute><PlataformaWhatsApp /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/gateways" element={<PlataformaRoute><PlataformaGateways /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/push-fcm" element={<PlataformaRoute><PlataformaPushFcm /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/roteamento-financeiro" element={<PlataformaRoute><PlataformaRoteamentoFinanceiro /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/ia" element={<PlataformaRoute><PlataformaIA /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/white-label" element={<PlataformaRoute><PlataformaWhiteLabel /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/monitoramento" element={<PlataformaRoute><PlataformaMonitoramento /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/configuracoes" element={<PlataformaRoute><PlataformaConfiguracoes /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/auditoria" element={<PlataformaRoute><PlataformaAuditoria /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/central-ajuda-global" element={<PlataformaRoute><PlataformaCentralAjudaGlobal /></PlataformaRoute>} />
          <Route path="plataforma-integracoes/institucional" element={<PlataformaRoute><PlataformaInstitucional /></PlataformaRoute>} />
  
          {/* ===== CONTABILIDADE ===== */}
          <Route path="contabilidade" element={<ContabDashboard />} />
          <Route path="contabilidade/escritorios" element={<ContabEscritorios />} />
          <Route path="contabilidade/escritorios/novo" element={<ContabEscritorioFormulario modo="novo" />} />
          <Route path="contabilidade/escritorios/:id" element={<ContabEscritorioFormulario modo="visualizar" />} />
          <Route path="contabilidade/escritorios/:id/editar" element={<ContabEscritorioFormulario modo="editar" />} />
          <Route path="contabilidade/convites" element={<ContabConvites />} />
          <Route path="contabilidade/solicitacoes" element={<ContabSolicitacoes />} />
          <Route path="contabilidade/usuarios-contabeis" element={<ContabUsuariosContabeis />} />
          <Route path="contabilidade/documentos" element={<ContabDocumentos />} />
          <Route path="contabilidade/obrigacoes-fiscais" element={<ContabObrigacoesFiscais />} />
          <Route path="contabilidade/folha-pagamento" element={<ContabFolhaPagamento />} />
          <Route path="contabilidade/relatorios" element={<ContabRelatorios />} />
          <Route path="contabilidade/auditoria" element={<ContabAuditoria />} />
          <Route path="contabilidade/configuracoes" element={<ContabConfiguracoes />} />
  
          {/* ===== MAPA DE CALOR ===== */}
          <Route path="mapa-calor" element={<MapaCalor />} />
  
          {/* ===== MARKETING & PROMOÇÕES ===== */}
          <Route path="cupons" element={<MarketingDashboard />} />
          <Route path="cupons/campanhas" element={<MarketingCampanhas />} />
          <Route path="cupons/cupons" element={<MarketingCupons />} />
          <Route path="cupons/cashback" element={<MarketingCashback />} />
          <Route path="cupons/fidelidade" element={<MarketingFidelidade />} />
          <Route path="cupons/indique-e-ganhe" element={<MarketingIndiqueGanhe />} />
          <Route path="cupons/promocoes-automaticas" element={<MarketingPromocoesAutomaticas />} />
          <Route path="cupons/bonus-motoristas" element={<MarketingBonusMotoristas />} />
          <Route path="cupons/segmentacao" element={<MarketingSegmentacao />} />
          <Route path="cupons/calendario" element={<MarketingCalendario />} />
          <Route path="cupons/relatorios" element={<MarketingRelatorios />} />
          <Route path="cupons/auditoria" element={<MarketingAuditoria />} />
  
          {/* ===== MARKETPLACE ===== */}
          <Route path="marketplace" element={<MarketplaceDashboard />} />
          <Route path="marketplace/produtos" element={<MarketplaceProdutos />} />
          <Route path="marketplace/servicos" element={<MarketplaceServicos />} />
          <Route path="marketplace/parceiros" element={<MarketplaceParceiros />} />
          <Route path="marketplace/beneficios" element={<MarketplaceBeneficios />} />
          <Route path="marketplace/convenios" element={<MarketplaceConvenios />} />
          <Route path="marketplace/seguros" element={<MarketplaceSeguros />} />
          <Route path="marketplace/cursos" element={<MarketplaceCursos />} />
          <Route path="marketplace/assinaturas" element={<MarketplaceAssinaturas />} />
          <Route path="marketplace/ofertas" element={<MarketplaceOfertas />} />
          <Route path="marketplace/pedidos" element={<MarketplacePedidos />} />
          <Route path="marketplace/comissoes" element={<MarketplaceComissoes />} />
          <Route path="marketplace/relatorios" element={<MarketplaceRelatorios />} />
          <Route path="marketplace/auditoria" element={<MarketplaceAuditoria />} />
  
          {/* ===== CENTRAL DE COMUNICAÇÃO ===== */}
          {/* Auditoria Central de Comunicação (2026-09) — ModuleRoute replica no
              cliente o RBAC + enabledModules já reais no backend (mesmo padrão
              do Gate 7 da Central de Atendimento): nunca deixa a tela montar
              pra quem não tem acesso, nem por URL direta/refresh/deep link. */}
          <Route path="central-comunicacao" element={
            <ModuleRoute moduleId="central-comunicacao" allowedRoles={CENTRAL_COMUNICACAO_ROLES}><CentralComunicacaoDashboard /></ModuleRoute>
          } />
          <Route path="central-comunicacao/conversas" element={
            <ModuleRoute moduleId="central-comunicacao" allowedRoles={CENTRAL_COMUNICACAO_ROLES}><CentralComunicacaoConversas /></ModuleRoute>
          } />
          <Route path="central-comunicacao/grupos" element={
            <ModuleRoute moduleId="central-comunicacao" allowedRoles={CENTRAL_COMUNICACAO_ROLES}><CentralComunicacaoGrupos /></ModuleRoute>
          } />
          <Route path="central-comunicacao/comunicados" element={
            <ModuleRoute moduleId="central-comunicacao" allowedRoles={CENTRAL_COMUNICACAO_ROLES}><CentralComunicacaoComunicados /></ModuleRoute>
          } />
          <Route path="central-comunicacao/arquivos" element={
            <ModuleRoute moduleId="central-comunicacao" allowedRoles={CENTRAL_COMUNICACAO_ROLES}><CentralComunicacaoArquivos /></ModuleRoute>
          } />
          <Route path="central-comunicacao/historico" element={
            <ModuleRoute moduleId="central-comunicacao" allowedRoles={CENTRAL_COMUNICACAO_ROLES}><CentralComunicacaoHistorico /></ModuleRoute>
          } />
          <Route path="central-comunicacao/configuracoes" element={
            <ModuleRoute moduleId="central-comunicacao" allowedRoles={CENTRAL_COMUNICACAO_ROLES}><CentralComunicacaoConfiguracoes /></ModuleRoute>
          } />
  
          {/* ===== CENTRAL DE DESPACHO ===== */}
          <Route path="central-despacho" element={<CentralDespachoDashboard />} />
          <Route path="central-despacho/metodos" element={<CentralDespachoMetodos />} />
          <Route path="central-despacho/categorias" element={<CentralDespachoCategorias />} />
          <Route path="central-despacho/raio" element={<CentralDespachoRaio />} />
          <Route path="central-despacho/excecoes" element={<CentralDespachoExcecoes />} />
          <Route path="central-despacho/modelos" element={<CentralDespachoModelos />} />
          <Route path="central-despacho/configuracoes" element={<CentralDespachoConfiguracoes />} />
  
          {/* ===== CENTRAL DE SUPORTE ===== */}
          <Route path="central-suporte" element={<CentralSuporteDashboard />} />
          <Route path="central-suporte/chamados" element={<CentralSuporteChamados />} />
          <Route path="central-suporte/solicitacoes" element={<CentralSuporteSolicitacoes />} />
          <Route path="central-suporte/incidentes" element={<CentralSuporteIncidentes />} />
          <Route path="central-suporte/sla" element={<CentralSuporteSla />} />
          <Route path="central-suporte/equipes" element={<CentralSuporteEquipes />} />
          <Route path="central-suporte/base-conhecimento" element={<CentralSuporteBaseConhecimento />} />
          <Route path="central-suporte/faq" element={<CentralSuporteFaq />} />
          <Route path="central-suporte/central-ajuda-motorista" element={<CentralSuporteAjudaMotorista />} />
          <Route path="central-suporte/categorias-reclamacao" element={<CentralSuporteCategoriasReclamacao />} />
          <Route path="central-suporte/objetos-perdidos" element={<CentralSuporteObjetosPerdidos />} />
          <Route path="central-suporte/categorias-objeto-perdido" element={<CentralSuporteCategoriasObjetoPerdido />} />
          <Route path="central-suporte/relatorios" element={<CentralSuporteRelatorios />} />
          <Route path="central-suporte/auditoria" element={<CentralSuporteAuditoria />} />
  
          {/* ===== IA & INSIGHTS ===== */}
          <Route path="ia-insights" element={<IaInsightsDashboard />} />
          <Route path="ia-insights/operacionais" element={<IaInsightsOperacionais />} />
          <Route path="ia-insights/financeiros" element={<IaInsightsFinanceiros />} />
          <Route path="ia-insights/comerciais" element={<IaInsightsComerciais />} />
          <Route path="ia-insights/motoristas" element={<IaInsightsMotoristas />} />
          <Route path="ia-insights/passageiros" element={<IaInsightsPassageiros />} />
          <Route path="ia-insights/juridicos" element={<IaInsightsJuridicos />} />
          <Route path="ia-insights/alertas" element={<IaInsightsAlertas />} />
          <Route path="ia-insights/oportunidades" element={<IaInsightsOportunidades />} />
          <Route path="ia-insights/configuracoes" element={<IaInsightsConfiguracoes />} />
  
          {/* ===== CENTRAL DE NOTIFICAÇÕES ===== */}
          <Route path="central-notificacoes" element={<CentralNotifDashboard />} />
          <Route path="central-notificacoes/nova" element={<CentralNotifNova />} />
          <Route path="central-notificacoes/agendamentos" element={<CentralNotifAgendamentos />} />
          <Route path="central-notificacoes/historico" element={<CentralNotifHistorico />} />
          <Route path="central-notificacoes/modelos" element={<CentralNotifModelos />} />
          <Route path="central-notificacoes/segmentacoes" element={<CentralNotifSegmentacoes />} />
          <Route path="central-notificacoes/configuracoes" element={<CentralNotifConfiguracoes />} />
  
          {/* ===== MULTI-EMPRESA ===== */}
          <Route path="multi-empresa" element={<CorporativoDashboard />} />
          <Route path="multi-empresa/empresas" element={<CorporativoEmpresas />} />
          <Route path="multi-empresa/contratos" element={<CorporativoContratos />} />
          <Route path="multi-empresa/funcionarios" element={<CorporativoFuncionarios />} />
          <Route path="multi-empresa/centros-custo" element={<CorporativoCentrosCusto />} />
          <Route path="multi-empresa/regras-utilizacao" element={<CorporativoRegrasUtilizacao />} />
          <Route path="multi-empresa/solicitacoes" element={<CorporativoSolicitacoes />} />
          <Route path="multi-empresa/corridas-corporativas" element={<CorporativoCorridasCorporativas />} />
          <Route path="multi-empresa/faturamento" element={<CorporativoFaturamento />} />
          <Route path="multi-empresa/relatorios" element={<CorporativoRelatorios />} />
          <Route path="multi-empresa/auditoria" element={<CorporativoAuditoria />} />
  
          {/* ===== ANALYTICS ===== */}
          <Route path="analytics" element={<AnalyticsDashboard />} />
          <Route path="analytics/operacional" element={<AnalyticsOperacional />} />
          <Route path="analytics/ia" element={<AnalyticsIa />} />
          <Route path="analytics/financeiro" element={<AnalyticsFinanceiro />} />
          <Route path="analytics/corridas" element={<AnalyticsCorridas />} />
          <Route path="analytics/motoristas" element={<AnalyticsMotoristas />} />
          <Route path="analytics/passageiros" element={<AnalyticsPassageiros />} />
          <Route path="analytics/franquias" element={<AnalyticsFranquias />} />
          <Route path="analytics/corporativo" element={<AnalyticsCorporativo />} />
          <Route path="analytics/marketing" element={<AnalyticsMarketing />} />
          <Route path="analytics/marketplace" element={<AnalyticsMarketplace />} />
          <Route path="analytics/servicos-personalizados" element={<AnalyticsServicosPersonalizados />} />
          <Route path="analytics/seguranca" element={<AnalyticsSeguranca />} />
          <Route path="analytics/geografico" element={<AnalyticsGeografico />} />
          <Route path="analytics/comparativos" element={<AnalyticsComparativos />} />
          <Route path="analytics/construtor-dashboards" element={<AnalyticsConstrutorDashboards />} />
          <Route path="analytics/exportacoes" element={<AnalyticsExportacoes />} />
          <Route path="analytics/auditoria" element={<AnalyticsAuditoria />} />
  
        </Route>
      </Routes>
    </React.Suspense>
  );
};

export default Router;
