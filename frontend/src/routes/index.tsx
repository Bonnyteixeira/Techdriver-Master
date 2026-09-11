import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "../pages/login";
import ProtectedRoute from "../components/ProtectedRoute";
import ModuleRoute from "../components/ModuleRoute";

/* ======================================================
   LAYOUT GLOBAL
====================================================== */
import App from "../App";

/* ======================================================
   DASHBOARD CORPORATIVO
====================================================== */
import DashboardCorporativo from "../modules/dashboard-corporativo/pages/DashboardCorporativo";

/* ======================================================
   CENTRAL OPERACIONAL LIVE
====================================================== */
import CentralOperacionalLive from "../modules/central-operacional-live/pages";

/* ======================================================
   CORRIDAS TEMPO REAL
====================================================== */
import CorridasDashboard from "../modules/corridas-tempo-real/pages/Dashboard";
import CorridasListagem from "../modules/corridas-tempo-real/pages/Listagem";
import CorridasTempoRealAoVivo from "../modules/corridas-tempo-real/pages/ao-vivo";
import CorridasAgendadas from "../modules/corridas-tempo-real/pages/agendadas";
import CorridasCanceladasPage from "../modules/corridas-tempo-real/pages/canceladas";
import CentralMonitoramento from "../modules/corridas-tempo-real/pages/monitoramento";
import CorridasOcorrencias from "../modules/corridas-tempo-real/pages/ocorrencias";
import CorridasHistorico from "../modules/corridas-tempo-real/pages/historico";
import CorridasConfiguracoes from "../modules/corridas-tempo-real/pages/configuracoes";

/* ======================================================
   EXPANSÃO & VENDAS
====================================================== */
import ListagemFranquias from "../modules/franquias/pages/Listagem";
import MinhaMarca from "../modules/minha-marca/pages";
import CadastroFranquia from "../modules/franquias/pages/Cadastro";
import DetalhesFranquia from "../modules/franquias/pages/Detalhes";

/* ======================================================
   CENTRAL DE ATENDIMENTO
====================================================== */
import CentralAtendimentoDashboard from "../modules/central-atendimento/pages/Dashboard";
import CANovaSolicitacao from "../modules/central-atendimento/pages/nova-solicitacao";
import CAEmAtendimento from "../modules/central-atendimento/pages/em-atendimento";
import CAAgendadas from "../modules/central-atendimento/pages/agendadas";
import CAClientesFrequentes from "../modules/central-atendimento/pages/clientes-frequentes";
import CAHistorico from "../modules/central-atendimento/pages/historico";
import CAConfiguracoes from "../modules/central-atendimento/pages/configuracoes";

/* ======================================================
   SERVIÇOS PERSONALIZADOS
====================================================== */
import ServicosDashboard from "../modules/servicos-personalizados/pages/Dashboard";
import ServicosLista from "../modules/servicos-personalizados/pages/servicos";
import ServicoFormPage from "../modules/servicos-personalizados/pages/servicos/ServicoForm";
import ServicosCategorias from "../modules/servicos-personalizados/pages/categorias";
import ServicosTemplates from "../modules/servicos-personalizados/pages/templates";
import ServicosPrecificacao from "../modules/servicos-personalizados/pages/precificacao";
import ServicosCompatibilidades from "../modules/servicos-personalizados/pages/compatibilidades";
import ServicosElegibilidade from "../modules/servicos-personalizados/pages/elegibilidade";
import ServicosDistribuicao from "../modules/servicos-personalizados/pages/distribuicao-financeira";
import ServicosRegras from "../modules/servicos-personalizados/pages/regras-operacionais";
import ServicosGeografica from "../modules/servicos-personalizados/pages/disponibilidade-geografica";
import ServicosRelatorios from "../modules/servicos-personalizados/pages/relatorios";
import ServicosAuditoria from "../modules/servicos-personalizados/pages/auditoria";

/* ======================================================
   RELATÓRIOS DE MOBILIDADE
====================================================== */
import ControladoriaDashboard from "../modules/controladoria/pages/Dashboard";
import ControladoriaReceitas from "../modules/controladoria/pages/receitas";
import ControladoriaDespesas from "../modules/controladoria/pages/despesas";
import ControladoriaCentrosCusto from "../modules/controladoria/pages/centros-custo";
import ControladoriaDre from "../modules/controladoria/pages/dre";
import ControladoriaFluxoCaixa from "../modules/controladoria/pages/fluxo-caixa";
import ControladoriaIndicadores from "../modules/controladoria/pages/indicadores";
import ControladoriaRelatorios from "../modules/controladoria/pages/relatorios";
import ControladoriaConfiguracoes from "../modules/controladoria/pages/configuracoes";

/* ======================================================
   MOTORISTAS
====================================================== */
import MotoristasDashboard from "../modules/motoristas/pages/Dashboard";
import MotoristasListagem from "../modules/motoristas/pages/Listagem";
import NovoMotorista from "../modules/motoristas/pages/criar";
import EditarMotorista from "../modules/motoristas/pages/editar";
import VisualizarMotorista from "../modules/motoristas/pages/visualizar";
import DocumentosObrigatorios from "../modules/motoristas/pages/documentos-obrigatorios";
import AprovacoesMotoristas from "../modules/motoristas/pages/aprovacoes";
import AnaliseCadastroMotorista from "../modules/motoristas/pages/aprovacoes/detalhe";
import CategoriasHabilitadasMotoristas from "../modules/motoristas/pages/categorias-habilitadas";
import BloqueiosSuspensoesMotoristas from "../modules/motoristas/pages/bloqueios-suspensoes";
import AvaliacoesMotoristas from "../modules/motoristas/pages/avaliacoes";
import HistoricoAtividadesMotoristas from "../modules/motoristas/pages/historico-atividades";
import ConfiguracoesMotoristas from "../modules/motoristas/pages/configuracoes";

/* ======================================================
   PASSAGEIROS
====================================================== */
import PassageirosDashboard from "../modules/passageiros/pages/Dashboard";
import PassageirosListagem from "../modules/passageiros/pages/Listagem";
import NovoPassageiro from "../modules/passageiros/pages/criar";
import EditarPassageiro from "../modules/passageiros/pages/editar";
import AprovacoesPassageiros from "../modules/passageiros/pages/aprovacoes";
import AvaliacoesPassageiros from "../modules/passageiros/pages/avaliacoes";
import CuponsVinculadosPassageiros from "../modules/passageiros/pages/cupons-vinculados";
import BloqueiosSuspensoesPassageiros from "../modules/passageiros/pages/bloqueios-suspensoes";
import HistoricoAtividadesPassageiros from "../modules/passageiros/pages/historico-atividades";
import ConfiguracoesPassageiros from "../modules/passageiros/pages/configuracoes";

/* ======================================================
   VEÍCULOS
====================================================== */
import VeiculosDashboard from "../modules/veiculos/pages/Dashboard";
import VeiculosListagem from "../modules/veiculos/pages/Listagem";
import NovoVeiculo from "../modules/veiculos/pages/criar";
import EditarVeiculo from "../modules/veiculos/pages/editar";
import AprovacoesVeiculos from "../modules/veiculos/pages/aprovacoes";
import CategoriasPermitidasVeiculos from "../modules/veiculos/pages/categorias-permitidas";
import BloqueiosSuspensoesVeiculos from "../modules/veiculos/pages/bloqueios-suspensoes";
import HistoricoAtividadesVeiculos from "../modules/veiculos/pages/historico-atividades";
import ConfiguracoesVeiculos from "../modules/veiculos/pages/configuracoes";

/* ======================================================
   CATEGORIAS
====================================================== */
import CategoriasMain from "../modules/categorias/pages";
import CriarCategoriaMain from "../modules/categorias/pages/criar-categoria";
import EditarCategoriaMain from "../modules/categorias/pages/editar-categoria";
import VisualizarCategoriaMain from "../modules/categorias/pages/visualizar-categoria";

/* ======================================================
   TARIFAS & PREÇOS
====================================================== */
import TarifasDinamicas from "../modules/tarifas-dinamicas/pages";
import TarifaBase from "../modules/tarifas-dinamicas/pages/TarifaBase";
import NovaTarifaDinamica from "../modules/tarifas-dinamicas/pages/Nova";
import EditarTarifaDinamica from "../modules/tarifas-dinamicas/pages/Editar";
import VisualizarTarifaDinamica from "../modules/tarifas-dinamicas/pages/Visualizar";

/* ======================================================
   CERCAS GEOGRÁFICAS
====================================================== */
import CercasDashboard from "../modules/cercas-geograficas/pages/Dashboard";
import CercasListagem from "../modules/cercas-geograficas/pages/Listagem";
import NovaCerca from "../modules/cercas-geograficas/pages/criar";
import EditarCerca from "../modules/cercas-geograficas/pages/editar";
import VisualizarCerca from "../modules/cercas-geograficas/pages/visualizar";

/* ======================================================
   CENTRAL DE INTELIGÊNCIA URBANA
====================================================== */
import CiuDashboardUrbano from "../modules/central-inteligencia-urbana/pages/dashboard-urbano";
import CiuZonasUrbanas from "../modules/central-inteligencia-urbana/pages/zonas-urbanas";
import CiuZonaUrbanaForm from "../modules/central-inteligencia-urbana/pages/zonas-urbanas/Form";
import CiuPontosEstrategicos from "../modules/central-inteligencia-urbana/pages/pontos-estrategicos";
import CiuEventosUrbanos from "../modules/central-inteligencia-urbana/pages/eventos-urbanos";
import CiuMobilidadeTransito from "../modules/central-inteligencia-urbana/pages/mobilidade-transito";
import CiuAreasOperacionais from "../modules/central-inteligencia-urbana/pages/areas-operacionais";
import CiuAreaOperacionalForm from "../modules/central-inteligencia-urbana/pages/areas-operacionais/Form";
import CiuMapaCalor from "../modules/central-inteligencia-urbana/pages/mapa-calor";
import CiuInsightsUrbanos from "../modules/central-inteligencia-urbana/pages/insights-urbanos";

/* ======================================================
   FINANCEIRO
====================================================== */
import FinanceiroDashboard from "../modules/financeiro/pages/Dashboard";
import FinanceiroReceitas from "../modules/financeiro/pages/receitas";
import FinanceiroAssinaturas from "../modules/financeiro/pages/assinaturas";
import FinanceiroDiarias from "../modules/financeiro/pages/diarias";
import FinanceiroComissoes from "../modules/financeiro/pages/comissoes";
import FinanceiroRoyalties from "../modules/financeiro/pages/royalties";
import FinanceiroRepasses from "../modules/financeiro/pages/repasses";
import FinanceiroExtrato from "../modules/financeiro/pages/extrato";
import FinanceiroFluxoCaixa from "../modules/financeiro/pages/fluxo-caixa";
import FinanceiroRelatorios from "../modules/financeiro/pages/relatorios";
import FinanceiroConfiguracoes from "../modules/financeiro/pages/configuracoes";
import GestaoOperacionalDashboard from "../modules/gestao-operacional/pages/Dashboard";
import GestaoOperacionalCarteiras from "../modules/gestao-operacional/pages/carteiras";
import GestaoOperacionalRepasses from "../modules/gestao-operacional/pages/repasses";
import GestaoOperacionalSaques from "../modules/gestao-operacional/pages/saques";
import GestaoOperacionalAssinaturas from "../modules/gestao-operacional/pages/assinaturas";
import GestaoOperacionalDiarias from "../modules/gestao-operacional/pages/diarias";
import GestaoOperacionalLiquidacao from "../modules/gestao-operacional/pages/liquidacao";
import GestaoOperacionalRegrasOperacionais from "../modules/gestao-operacional/pages/regras-operacionais";
import GestaoOperacionalAuditoria from "../modules/gestao-operacional/pages/auditoria";

/* ======================================================
   JURÍDICO & CONTRATOS
====================================================== */
import JuridicoDashboard from "../modules/juridico-contratos/pages/Dashboard";
import JuridicoContratosLista from "../modules/juridico-contratos/pages/contratos";
import JuridicoLicencasAutorizacoes from "../modules/juridico-contratos/pages/licencas-autorizacoes";
import JuridicoAssinaturas from "../modules/juridico-contratos/pages/assinaturas";
import JuridicoDocumentosJuridicos from "../modules/juridico-contratos/pages/documentos-juridicos";
import JuridicoProcuracoes from "../modules/juridico-contratos/pages/procuracoes";
import JuridicoTermosPoliticas from "../modules/juridico-contratos/pages/termos-politicas";
import JuridicoComplianceRede from "../modules/juridico-contratos/pages/compliance-rede";
import JuridicoPendencias from "../modules/juridico-contratos/pages/pendencias";
import JuridicoAuditoria from "../modules/juridico-contratos/pages/auditoria";
import JuridicoConfiguracoes from "../modules/juridico-contratos/pages/configuracoes";

/* ======================================================
   RECURSOS HUMANOS
====================================================== */
import RHDashboard from "../modules/recursos-humanos/pages/Dashboard";
import RHFuncionarios from "../modules/recursos-humanos/pages/funcionarios";
import RHFuncionarioFormulario from "../modules/recursos-humanos/pages/funcionarios/Formulario";
import RHFuncoesCargos from "../modules/recursos-humanos/pages/funcoes-cargos";
import RHDepartamentos from "../modules/recursos-humanos/pages/departamentos";
import RHPermissoes from "../modules/recursos-humanos/pages/permissoes";
import RHOrganograma from "../modules/recursos-humanos/pages/organograma";
import RHControleAcessos from "../modules/recursos-humanos/pages/controle-acessos";
import RHAuditoria from "../modules/recursos-humanos/pages/auditoria";
import RHConfiguracoes from "../modules/recursos-humanos/pages/configuracoes";

/* ======================================================
   SEGURANÇA & GESTÃO DE RISCOS
====================================================== */
import SegurancaRiscoDashboard from "../modules/seguranca-risco/pages/Dashboard";
import SegurancaOcorrencias from "../modules/seguranca-risco/pages/ocorrencias";
import SegurancaIncidentes from "../modules/seguranca-risco/pages/incidentes";
import SegurancaMotoristasRisco from "../modules/seguranca-risco/pages/motoristas-risco";
import SegurancaPassageirosRisco from "../modules/seguranca-risco/pages/passageiros-risco";
import SegurancaVeiculosRisco from "../modules/seguranca-risco/pages/veiculos-risco";
import SegurancaFraudes from "../modules/seguranca-risco/pages/fraudes";
import SegurancaBloqueios from "../modules/seguranca-risco/pages/bloqueios";
import SegurancaPanico from "../modules/seguranca-risco/pages/panico";
import SegurancaCentralSeguranca from "../modules/seguranca-risco/pages/central-seguranca";
import SegurancaMonitoramento from "../modules/seguranca-risco/pages/monitoramento";
import SegurancaAreasRisco from "../modules/seguranca-risco/pages/areas-risco";
import SegurancaRegras from "../modules/seguranca-risco/pages/regras";
import SegurancaRelatorios from "../modules/seguranca-risco/pages/relatorios";
import SegurancaAuditoria from "../modules/seguranca-risco/pages/auditoria";
import SegurancaLgpd from "../modules/seguranca-risco/pages/lgpd";

/* ======================================================
   PAGAMENTOS
====================================================== */
import PagamentosDashboard from "../modules/pagamentos/pages/Dashboard";
import PagamentosTransacoes from "../modules/pagamentos/pages/transacoes";
import PagamentosPix from "../modules/pagamentos/pages/pix";
import PagamentosCartoes from "../modules/pagamentos/pages/cartoes";
import PagamentosBoletos from "../modules/pagamentos/pages/boletos";
import PagamentosReembolsos from "../modules/pagamentos/pages/reembolsos";
import PagamentosFalhas from "../modules/pagamentos/pages/falhas";
import PagamentosConciliacao from "../modules/pagamentos/pages/conciliacao";
import PagamentosLogs from "../modules/pagamentos/pages/logs";
import PagamentosConfiguracoes from "../modules/pagamentos/pages/configuracoes";

/* ======================================================
   USUÁRIOS ADMINISTRATIVOS
====================================================== */
import UsuariosAdministrativosMain from "../modules/usuarios-administrativos/pages";
import UsuariosAdministrativosCargos from "../modules/usuarios-administrativos/pages/cargos";

/* ======================================================
   PLATAFORMA & INTEGRAÇÕES
====================================================== */
import PlataformaDashboard from "../modules/plataforma-integracoes/pages/Dashboard";
import PlataformaAplicativoMobile from "../modules/plataforma-integracoes/pages/aplicativo-mobile";
import PlataformaIdiomas from "../modules/plataforma-integracoes/pages/idiomas";
import PlataformaGoogleMaps from "../modules/plataforma-integracoes/pages/google-maps";
import PlataformaClima from "../modules/plataforma-integracoes/pages/clima";
import PlataformaEmailCorporativo from "../modules/plataforma-integracoes/pages/email-corporativo";
import PlataformaWhatsApp from "../modules/plataforma-integracoes/pages/whatsapp";
import PlataformaGateways from "../modules/plataforma-integracoes/pages/gateways";
import PlataformaPushFcm from "../modules/plataforma-integracoes/pages/push-fcm";
import PlataformaRoteamentoFinanceiro from "../modules/plataforma-integracoes/pages/roteamento-financeiro";
import PlataformaIA from "../modules/plataforma-integracoes/pages/ia";
import PlataformaWhiteLabel from "../modules/plataforma-integracoes/pages/white-label";
import PlataformaMonitoramento from "../modules/plataforma-integracoes/pages/monitoramento";
import PlataformaConfiguracoes from "../modules/plataforma-integracoes/pages/configuracoes";
import PlataformaAuditoria from "../modules/plataforma-integracoes/pages/auditoria";
import PlataformaCentralAjudaGlobal from "../modules/plataforma-integracoes/pages/central-ajuda-global";
import PlataformaInstitucional from "../modules/plataforma-integracoes/pages/institucional";

/* ======================================================
   CONTABILIDADE (NOVO)
====================================================== */
import ContabDashboard from "../modules/contabilidade/pages/Dashboard";
import ContabEscritorios from "../modules/contabilidade/pages/escritorios";
import ContabConvites from "../modules/contabilidade/pages/convites";
import ContabSolicitacoes from "../modules/contabilidade/pages/solicitacoes";
import ContabEscritorioFormulario from "../modules/contabilidade/pages/escritorios/Formulario";
import ContabUsuariosContabeis from "../modules/contabilidade/pages/usuarios-contabeis";
import ContabDocumentos from "../modules/contabilidade/pages/documentos";
import ContabObrigacoesFiscais from "../modules/contabilidade/pages/obrigacoes-fiscais";
import ContabFolhaPagamento from "../modules/contabilidade/pages/folha-pagamento";
import ContabRelatorios from "../modules/contabilidade/pages/relatorios";
import ContabAuditoria from "../modules/contabilidade/pages/auditoria";
import ContabConfiguracoes from "../modules/contabilidade/pages/configuracoes";

/* ======================================================
   CIDADES
====================================================== */
import MapaCalor from "../modules/mapa-calor/pages";

/* ======================================================
   MARKETING & PROMOÇÕES
====================================================== */
import MarketingDashboard from "../modules/cupons/pages/Dashboard";
import MarketingCampanhas from "../modules/cupons/pages/campanhas";
import MarketingCupons from "../modules/cupons/pages/cupons";
import MarketingCashback from "../modules/cupons/pages/cashback";
import MarketingFidelidade from "../modules/cupons/pages/fidelidade";
import MarketingIndiqueGanhe from "../modules/cupons/pages/indique-e-ganhe";
import MarketingPromocoesAutomaticas from "../modules/cupons/pages/promocoes-automaticas";
import MarketingBonusMotoristas from "../modules/cupons/pages/bonus-motoristas";
import MarketingSegmentacao from "../modules/cupons/pages/segmentacao";
import MarketingCalendario from "../modules/cupons/pages/calendario";
import MarketingRelatorios from "../modules/cupons/pages/relatorios";
import MarketingAuditoria from "../modules/cupons/pages/auditoria";

/* ======================================================
   MARKETPLACE
====================================================== */
import MarketplaceDashboard from "../modules/marketplace/pages/Dashboard";
import MarketplaceProdutos from "../modules/marketplace/pages/produtos";
import MarketplaceServicos from "../modules/marketplace/pages/servicos";
import MarketplaceParceiros from "../modules/marketplace/pages/parceiros";
import MarketplaceBeneficios from "../modules/marketplace/pages/beneficios";
import MarketplaceConvenios from "../modules/marketplace/pages/convenios";
import MarketplaceSeguros from "../modules/marketplace/pages/seguros";
import MarketplaceCursos from "../modules/marketplace/pages/cursos";
import MarketplaceAssinaturas from "../modules/marketplace/pages/assinaturas";
import MarketplaceOfertas from "../modules/marketplace/pages/ofertas";
import MarketplacePedidos from "../modules/marketplace/pages/pedidos";
import MarketplaceComissoes from "../modules/marketplace/pages/comissoes";
import MarketplaceRelatorios from "../modules/marketplace/pages/relatorios";
import MarketplaceAuditoria from "../modules/marketplace/pages/auditoria";

/* ======================================================
   CENTRAL DE DESPACHO
====================================================== */
import CentralDespachoDashboard from "../modules/central-despacho/pages/Dashboard";
import CentralDespachoMetodos from "../modules/central-despacho/pages/metodos";
import CentralDespachoCategorias from "../modules/central-despacho/pages/categorias";
import CentralDespachoRaio from "../modules/central-despacho/pages/raio";
import CentralDespachoExcecoes from "../modules/central-despacho/pages/excecoes";
import CentralDespachoModelos from "../modules/central-despacho/pages/modelos";
import CentralDespachoConfiguracoes from "../modules/central-despacho/pages/configuracoes";

/* ======================================================
   CENTRAL DE COMUNICAÇÃO
====================================================== */
import CentralComunicacaoDashboard from "../modules/central-comunicacao/pages/Dashboard";
import CentralComunicacaoConversas from "../modules/central-comunicacao/pages/conversas";
import CentralComunicacaoGrupos from "../modules/central-comunicacao/pages/grupos";
import CentralComunicacaoComunicados from "../modules/central-comunicacao/pages/comunicados";
import CentralComunicacaoArquivos from "../modules/central-comunicacao/pages/arquivos";
import CentralComunicacaoHistorico from "../modules/central-comunicacao/pages/historico";
import CentralComunicacaoConfiguracoes from "../modules/central-comunicacao/pages/configuracoes";

/* ======================================================
   CENTRAL DE SUPORTE
====================================================== */
import CentralSuporteDashboard from "../modules/central-suporte/pages/Dashboard";
import CentralSuporteChamados from "../modules/central-suporte/pages/chamados";
import CentralSuporteSolicitacoes from "../modules/central-suporte/pages/solicitacoes";
import CentralSuporteIncidentes from "../modules/central-suporte/pages/incidentes";
import CentralSuporteSla from "../modules/central-suporte/pages/sla";
import CentralSuporteEquipes from "../modules/central-suporte/pages/equipes";
import CentralSuporteBaseConhecimento from "../modules/central-suporte/pages/base-conhecimento";
import CentralSuporteFaq from "../modules/central-suporte/pages/faq";
import CentralSuporteAjudaMotorista from "../modules/central-suporte/pages/central-ajuda-motorista";
import CentralSuporteCategoriasReclamacao from "../modules/central-suporte/pages/categorias-reclamacao";
import CentralSuporteObjetosPerdidos from "../modules/central-suporte/pages/objetos-perdidos";
import CentralSuporteCategoriasObjetoPerdido from "../modules/central-suporte/pages/categorias-objeto-perdido";
import CentralSuporteRelatorios from "../modules/central-suporte/pages/relatorios";
import CentralSuporteAuditoria from "../modules/central-suporte/pages/auditoria";

/* ======================================================
   IA & INSIGHTS
====================================================== */
import IaInsightsDashboard from "../modules/ia-insights/pages/Dashboard";
import IaInsightsOperacionais from "../modules/ia-insights/pages/operacionais";
import IaInsightsFinanceiros from "../modules/ia-insights/pages/financeiros";
import IaInsightsComerciais from "../modules/ia-insights/pages/comerciais";
import IaInsightsMotoristas from "../modules/ia-insights/pages/motoristas";
import IaInsightsPassageiros from "../modules/ia-insights/pages/passageiros";
import IaInsightsJuridicos from "../modules/ia-insights/pages/juridicos";
import IaInsightsAlertas from "../modules/ia-insights/pages/alertas";
import IaInsightsOportunidades from "../modules/ia-insights/pages/oportunidades";
import IaInsightsConfiguracoes from "../modules/ia-insights/pages/configuracoes";

/* ======================================================
   CENTRAL DE NOTIFICAÇÕES
====================================================== */
import CentralNotifDashboard from "../modules/central-notificacoes/pages/Dashboard";
import CentralNotifNova from "../modules/central-notificacoes/pages/nova";
import CentralNotifAgendamentos from "../modules/central-notificacoes/pages/agendamentos";
import CentralNotifHistorico from "../modules/central-notificacoes/pages/historico";
import CentralNotifModelos from "../modules/central-notificacoes/pages/modelos";
import CentralNotifSegmentacoes from "../modules/central-notificacoes/pages/segmentacoes";
import CentralNotifConfiguracoes from "../modules/central-notificacoes/pages/configuracoes";

/* ======================================================
   CORPORATIVO (ex-Multi-Empresa)
====================================================== */
import CorporativoDashboard from "../modules/multi-empresa/pages/Dashboard";
import CorporativoEmpresas from "../modules/multi-empresa/pages/empresas";
import CorporativoContratos from "../modules/multi-empresa/pages/contratos";
import CorporativoFuncionarios from "../modules/multi-empresa/pages/funcionarios";
import CorporativoCentrosCusto from "../modules/multi-empresa/pages/centros-custo";
import CorporativoRegrasUtilizacao from "../modules/multi-empresa/pages/regras-utilizacao";
import CorporativoSolicitacoes from "../modules/multi-empresa/pages/solicitacoes";
import CorporativoCorridasCorporativas from "../modules/multi-empresa/pages/corridas-corporativas";
import CorporativoFaturamento from "../modules/multi-empresa/pages/faturamento";
import CorporativoRelatorios from "../modules/multi-empresa/pages/relatorios";
import CorporativoAuditoria from "../modules/multi-empresa/pages/auditoria";


/* ======================================================
   ANALYTICS
====================================================== */
import AnalyticsDashboard from "../modules/analytics/pages/Dashboard";
import AnalyticsOperacional from "../modules/analytics/pages/operacional";
import AnalyticsIa from "../modules/analytics/pages/ia";
import AnalyticsFinanceiro from "../modules/analytics/pages/financeiro";
import AnalyticsCorridas from "../modules/analytics/pages/corridas";
import AnalyticsMotoristas from "../modules/analytics/pages/motoristas";
import AnalyticsPassageiros from "../modules/analytics/pages/passageiros";
import AnalyticsFranquias from "../modules/analytics/pages/franquias";
import AnalyticsCorporativo from "../modules/analytics/pages/corporativo";
import AnalyticsMarketing from "../modules/analytics/pages/marketing";
import AnalyticsMarketplace from "../modules/analytics/pages/marketplace";
import AnalyticsServicosPersonalizados from "../modules/analytics/pages/servicos-personalizados";
import AnalyticsSeguranca from "../modules/analytics/pages/seguranca";
import AnalyticsGeografico from "../modules/analytics/pages/geografico";
import AnalyticsComparativos from "../modules/analytics/pages/comparativos";
import AnalyticsConstrutorDashboards from "../modules/analytics/pages/construtor-dashboards";
import AnalyticsExportacoes from "../modules/analytics/pages/exportacoes";
import AnalyticsAuditoria from "../modules/analytics/pages/auditoria";

// GATE 7.2 · Portal Contábil (escritório de contabilidade — role CONTADOR)
import PortalContabilApp from "../modules/portal-contabil/PortalContabilApp";
import PortalDashboard from "../modules/portal-contabil/pages/Dashboard";
import PortalConvite from "../modules/portal-contabil/pages/Convite";
import PortalMinhasFranquias from "../modules/portal-contabil/pages/MinhasFranquias";
import PortalFinanceiro from "../modules/portal-contabil/pages/Financeiro";
import PortalDocumentos from "../modules/portal-contabil/pages/Documentos";
import PortalSolicitacoes from "../modules/portal-contabil/pages/Solicitacoes";
import PortalPacotes from "../modules/portal-contabil/pages/Pacotes";
import PortalExportacoes from "../modules/portal-contabil/pages/Exportacoes";
import PortalAuditoria from "../modules/portal-contabil/pages/Auditoria";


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
const Router: React.FC = () => {
  return (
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
        <Route path="dashboard-corporativo" element={<DashboardCorporativo />} />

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
        <Route path="corridas-tempo-real/configuracoes" element={<CorridasConfiguracoes />} />

        {/* ===== EXPANSÃO & VENDAS ===== */}
        <Route path="franquias" element={<ListagemFranquias />} />
        <Route path="minha-marca" element={<MinhaMarca />} />
        <Route path="franquias/novo" element={<CadastroFranquia />} />
        <Route path="franquias/:id" element={<DetalhesFranquia />} />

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
        <Route path="veiculos/:id/editar" element={<EditarVeiculo />} />

        {/* ===== CATEGORIAS ===== */}
        <Route path="categorias" element={<CategoriasMain />} />
        <Route path="categorias/novo" element={<CriarCategoriaMain />} />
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
        <Route path="gestao-operacional" element={<GestaoOperacionalDashboard />} />
        <Route path="gestao-operacional/carteiras" element={<GestaoOperacionalCarteiras />} />
        <Route path="gestao-operacional/repasses" element={<GestaoOperacionalRepasses />} />
        <Route path="gestao-operacional/saques" element={<GestaoOperacionalSaques />} />
        <Route path="gestao-operacional/assinaturas" element={<GestaoOperacionalAssinaturas />} />
        <Route path="gestao-operacional/diarias" element={<GestaoOperacionalDiarias />} />
        <Route path="gestao-operacional/liquidacao" element={<GestaoOperacionalLiquidacao />} />
        <Route path="gestao-operacional/regras-operacionais" element={<GestaoOperacionalRegrasOperacionais />} />
        <Route path="gestao-operacional/auditoria" element={<GestaoOperacionalAuditoria />} />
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

        {/* ===== PLATAFORMA & INTEGRAÇÕES ===== */}
        <Route path="plataforma-integracoes" element={<PlataformaDashboard />} />
        <Route path="plataforma-integracoes/aplicativo-mobile" element={<PlataformaAplicativoMobile />} />
        <Route path="plataforma-integracoes/idiomas" element={<PlataformaIdiomas />} />
        <Route path="plataforma-integracoes/google-maps" element={<PlataformaGoogleMaps />} />
        <Route path="plataforma-integracoes/clima" element={<PlataformaClima />} />
        <Route path="plataforma-integracoes/email-corporativo" element={<PlataformaEmailCorporativo />} />
        <Route path="plataforma-integracoes/whatsapp" element={<PlataformaWhatsApp />} />
        <Route path="plataforma-integracoes/gateways" element={<PlataformaGateways />} />
        <Route path="plataforma-integracoes/push-fcm" element={<PlataformaPushFcm />} />
        <Route path="plataforma-integracoes/roteamento-financeiro" element={<PlataformaRoteamentoFinanceiro />} />
        <Route path="plataforma-integracoes/ia" element={<PlataformaIA />} />
        <Route path="plataforma-integracoes/white-label" element={<PlataformaWhiteLabel />} />
        <Route path="plataforma-integracoes/monitoramento" element={<PlataformaMonitoramento />} />
        <Route path="plataforma-integracoes/configuracoes" element={<PlataformaConfiguracoes />} />
        <Route path="plataforma-integracoes/auditoria" element={<PlataformaAuditoria />} />
        <Route path="plataforma-integracoes/central-ajuda-global" element={<PlataformaCentralAjudaGlobal />} />
        <Route path="plataforma-integracoes/institucional" element={<PlataformaInstitucional />} />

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
  );
};

export default Router;
