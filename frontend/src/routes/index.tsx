import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "../pages/login";
import ProtectedRoute from "../components/ProtectedRoute";

/* ======================================================
   LAYOUT GLOBAL
====================================================== */
import App from "../App";

/* ======================================================
   DASHBOARD CORPORATIVO
====================================================== */
import DashboardCorporativo from "../modules/dashboard-corporativo/pages/DashboardCorporativo";
import ResumoFinanceiro from "../modules/dashboard-corporativo/pages/resumo-financeiro";
import MapaExpansao from "../modules/dashboard-corporativo/pages/mapa-expansao";
import AlertasSistema from "../modules/dashboard-corporativo/pages/alertas-sistema";
import IndicadoresMobilidade from "../modules/dashboard-corporativo/pages/indicadores-mobilidade";
import HeatmapResumido from "../modules/dashboard-corporativo/pages/heatmap-resumido";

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
import CAConvenios from "../modules/central-atendimento/pages/convenios";
import CAHistorico from "../modules/central-atendimento/pages/historico";
import CAConfiguracoes from "../modules/central-atendimento/pages/configuracoes";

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
   SEGURANÇA & RISCO
====================================================== */
import SegurancaRisco from "../modules/seguranca-risco/pages";
import VerificacaoFacial from "../modules/seguranca-risco/pages/verificacao-facial";
import Fraude from "../modules/seguranca-risco/pages/fraude";
import Riscos from "../modules/seguranca-risco/pages/riscos";
import RelatoriosIncidentes from "../modules/seguranca-risco/pages/relatorios-incidentes";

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
   SISTEMA & CONFIGURAÇÕES
====================================================== */
import SistemaConfiguracoes from "../modules/sistema-configuracoes/pages/SistemaConfiguracoes";
import BackupRecuperacao from "../modules/sistema-configuracoes/pages/backup-recuperacao";

import AppsWebsite from "../modules/sistema-configuracoes/pages/apps-website";
import CMS from "../modules/sistema-configuracoes/pages/cms";
import ConfigsApp from "../modules/sistema-configuracoes/pages/apps-website/configs-app";
import PushNotifications from "../modules/sistema-configuracoes/pages/apps-website/push-notifications";
import VersoesApp from "../modules/sistema-configuracoes/pages/apps-website/versoes";


import ConfiguracoesGlobais from "../modules/sistema-configuracoes/pages/configuracoes-globais";
import IntegracoesGlobais from "../modules/sistema-configuracoes/pages/configuracoes-globais/integracoes";
import ParametrizacoesGlobais from "../modules/sistema-configuracoes/pages/configuracoes-globais/parametrizacoes";
import RegrasNegocio from "../modules/sistema-configuracoes/pages/configuracoes-globais/regras-negocio";
import TemplatesGlobais from "../modules/sistema-configuracoes/pages/configuracoes-globais/templates";

import GestaoAcesso from "../modules/sistema-configuracoes/pages/gestao-acesso";
import UsuariosAcesso from "../modules/sistema-configuracoes/pages/gestao-acesso/usuarios";
import PerfisAcesso from "../modules/sistema-configuracoes/pages/gestao-acesso/perfis";
import AuditoriaAcesso from "../modules/sistema-configuracoes/pages/gestao-acesso/auditoria";
import SegurancaAcesso from "../modules/sistema-configuracoes/pages/gestao-acesso/seguranca";

import PersonalizacaoWhiteLabel from "../modules/sistema-configuracoes/pages/personalizacao-white-label";
import WLLogos from "../modules/sistema-configuracoes/pages/personalizacao-white-label/logos";
import WLDominios from "../modules/sistema-configuracoes/pages/personalizacao-white-label/dominios";
import WLCores from "../modules/sistema-configuracoes/pages/personalizacao-white-label/cores";

/* ======================================================
   CONTABILIDADE (NOVO)
====================================================== */
import ContabDashboard from "../modules/contabilidade/pages/Dashboard";
import ContabEscritorios from "../modules/contabilidade/pages/escritorios";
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
   CUPONS & PROMOÇÕES
====================================================== */
import CuponsPage from "../modules/cupons/pages";

/* ======================================================
   MARKETPLACE
====================================================== */
import Marketplace from "../modules/marketplace/pages";
import MarketplaceLista from "../modules/marketplace/pages/lista";
import MarketplaceCadastrar from "../modules/marketplace/pages/cadastrar";
import MarketplaceDetalhes from "../modules/marketplace/pages/detalhes";

/* ======================================================
   SIEM (em seguranca-risco)
====================================================== */
import SiemEventos from "../modules/seguranca-risco/pages/siem-eventos";
import SiemDashboard from "../modules/seguranca-risco/pages/siem-dashboard";

/* ======================================================
   INTERNACIONALIZAÇÃO
====================================================== */
import Internacionalizacao from "../modules/sistema-configuracoes/pages/internacionalizacao";

/* ======================================================
   MFA + NOTIFICAÇÕES
====================================================== */
import MFAConfig from "../modules/sistema-configuracoes/pages/gestao-acesso/mfa";
import Notificacoes from "../modules/sistema-configuracoes/pages/notificacoes";

/* ======================================================
   PORTAL DO FRANQUEADO
====================================================== */
import PortalFranqueado from "../modules/portal-franqueado";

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
import CentralSuporte from "../modules/central-suporte/pages";

/* ======================================================
   IA INSIGHTS
====================================================== */
import IaInsights from "../modules/ia-insights/pages";

/* ======================================================
   CATEGORIAS DE SERVIÇO
====================================================== */
import CategoriasServico from "../modules/categorias-servico/pages";

/* ======================================================
   MULTI-EMPRESA (NOVO)
====================================================== */
import MultiEmpresa from "../modules/multi-empresa/pages";
import MultiEmpresa_AcessosPermissoes from "../modules/multi-empresa/pages/acessos-permissoes";
import MultiEmpresa_ConfiguracoesEmpresas from "../modules/multi-empresa/pages/configuracoes-empresas";
import MultiEmpresa_EmpresasCadastradas from "../modules/multi-empresa/pages/empresas-cadastradas";
import MultiEmpresa_IntegracoesMultiplas from "../modules/multi-empresa/pages/integracoes-multiplas";
import MultiEmpresa_RelatoriosGerenciais from "../modules/multi-empresa/pages/relatorios-gerenciais";


/* ======================================================
   ROTAS
====================================================== */
const Router: React.FC = () => {
  return (
    <Routes>
      {/* Rota pública */}
      <Route path="/login" element={<LoginPage />} />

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
        <Route path="dashboard-corporativo/resumo-financeiro" element={<ResumoFinanceiro />} />
        <Route path="dashboard-corporativo/mapa-expansao" element={<MapaExpansao />} />
        <Route path="dashboard-corporativo/alertas-sistema" element={<AlertasSistema />} />
        <Route path="dashboard-corporativo/indicadores-mobilidade" element={<IndicadoresMobilidade />} />
        <Route path="dashboard-corporativo/heatmap-resumido" element={<HeatmapResumido />} />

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
        <Route path="franquias/novo" element={<CadastroFranquia />} />
        <Route path="franquias/:id" element={<DetalhesFranquia />} />

        {/* ===== CENTRAL DE ATENDIMENTO ===== */}
        <Route path="central-atendimento" element={<CentralAtendimentoDashboard />} />
        <Route path="central-atendimento/nova-solicitacao" element={<CANovaSolicitacao />} />
        <Route path="central-atendimento/em-atendimento" element={<CAEmAtendimento />} />
        <Route path="central-atendimento/agendadas" element={<CAAgendadas />} />
        <Route path="central-atendimento/clientes-frequentes" element={<CAClientesFrequentes />} />
        <Route path="central-atendimento/convenios" element={<CAConvenios />} />
        <Route path="central-atendimento/historico" element={<CAHistorico />} />
        <Route path="central-atendimento/configuracoes" element={<CAConfiguracoes />} />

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
        <Route path="tarifas-dinamicas/novo" element={<NovaTarifaDinamica />} />
        <Route path="tarifas-dinamicas/:id" element={<VisualizarTarifaDinamica />} />
        <Route path="tarifas-dinamicas/:id/editar" element={<EditarTarifaDinamica />} />

        {/* ===== CERCAS GEOGRÁFICAS ===== */}
        <Route path="cercas-geograficas" element={<CercasDashboard />} />
        <Route path="cercas-geograficas/listagem" element={<CercasListagem />} />
        <Route path="cercas-geograficas/novo" element={<NovaCerca />} />
        <Route path="cercas-geograficas/:id" element={<VisualizarCerca />} />
        <Route path="cercas-geograficas/:id/editar" element={<EditarCerca />} />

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

        {/* ===== SEGURANÇA & RISCO ===== */}
        <Route path="seguranca-risco" element={<SegurancaRisco />} />
        <Route path="seguranca-risco/verificacao-facial" element={<VerificacaoFacial />} />
        <Route path="seguranca-risco/fraude" element={<Fraude />} />
        <Route path="seguranca-risco/riscos" element={<Riscos />} />
        <Route path="seguranca-risco/relatorios-incidentes" element={<RelatoriosIncidentes />} />
        <Route path="seguranca-risco/siem-eventos" element={<SiemEventos />} />
        <Route path="seguranca-risco/siem-dashboard" element={<SiemDashboard />} />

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

        {/* ===== SISTEMA & CONFIGURAÇÕES ===== */}
        <Route path="sistema-configuracoes" element={<SistemaConfiguracoes />} />
        <Route path="sistema-configuracoes/apps-website" element={<AppsWebsite />} />
        <Route path="sistema-configuracoes/apps-website/cms" element={<CMS />} />
        <Route path="sistema-configuracoes/apps-website/configs-app" element={<ConfigsApp />} />
        <Route path="sistema-configuracoes/apps-website/push-notifications" element={<PushNotifications />} />
        <Route path="sistema-configuracoes/apps-website/versoes" element={<VersoesApp />} />
        <Route path="sistema-configuracoes/configuracoes-globais" element={<ConfiguracoesGlobais />} />
        <Route path="sistema-configuracoes/configuracoes-globais/integracoes" element={<IntegracoesGlobais />} />
        <Route path="sistema-configuracoes/configuracoes-globais/parametrizacoes" element={<ParametrizacoesGlobais />} />
        <Route path="sistema-configuracoes/configuracoes-globais/regras-negocio" element={<RegrasNegocio />} />
        <Route path="sistema-configuracoes/configuracoes-globais/templates" element={<TemplatesGlobais />} />
        <Route path="sistema-configuracoes/gestao-acesso" element={<GestaoAcesso />} />
        <Route path="sistema-configuracoes/gestao-acesso/usuarios" element={<UsuariosAcesso />} />
        <Route path="sistema-configuracoes/gestao-acesso/perfis" element={<PerfisAcesso />} />
        <Route path="sistema-configuracoes/gestao-acesso/auditoria" element={<AuditoriaAcesso />} />
        <Route path="sistema-configuracoes/gestao-acesso/seguranca" element={<SegurancaAcesso />} />
        <Route path="sistema-configuracoes/gestao-acesso/mfa" element={<MFAConfig />} />
        <Route path="sistema-configuracoes/personalizacao-white-label" element={<PersonalizacaoWhiteLabel />} />
        <Route path="sistema-configuracoes/personalizacao-white-label/logos" element={<WLLogos />} />
        <Route path="sistema-configuracoes/personalizacao-white-label/dominios" element={<WLDominios />} />
        <Route path="sistema-configuracoes/personalizacao-white-label/cores" element={<WLCores />} />
        <Route path="sistema-configuracoes/backup-recuperacao" element={<BackupRecuperacao />} />
        <Route path="sistema-configuracoes/internacionalizacao" element={<Internacionalizacao />} />
        <Route path="sistema-configuracoes/notificacoes" element={<Notificacoes />} />

        {/* ===== CONTABILIDADE ===== */}
        <Route path="contabilidade" element={<ContabDashboard />} />
        <Route path="contabilidade/escritorios" element={<ContabEscritorios />} />
        <Route path="contabilidade/escritorios/novo" element={<ContabEscritorioFormulario modo="novo" />} />
        <Route path="contabilidade/escritorios/:id" element={<ContabEscritorioFormulario modo="visualizar" />} />
        <Route path="contabilidade/escritorios/:id/editar" element={<ContabEscritorioFormulario modo="editar" />} />
        <Route path="contabilidade/usuarios-contabeis" element={<ContabUsuariosContabeis />} />
        <Route path="contabilidade/documentos" element={<ContabDocumentos />} />
        <Route path="contabilidade/obrigacoes-fiscais" element={<ContabObrigacoesFiscais />} />
        <Route path="contabilidade/folha-pagamento" element={<ContabFolhaPagamento />} />
        <Route path="contabilidade/relatorios" element={<ContabRelatorios />} />
        <Route path="contabilidade/auditoria" element={<ContabAuditoria />} />
        <Route path="contabilidade/configuracoes" element={<ContabConfiguracoes />} />

        {/* ===== MAPA DE CALOR ===== */}
        <Route path="mapa-calor" element={<MapaCalor />} />

        {/* ===== CUPONS & PROMOÇÕES ===== */}
        <Route path="cupons" element={<CuponsPage />} />

        {/* ===== MARKETPLACE ===== */}
        <Route path="marketplace" element={<Marketplace />} />
        <Route path="marketplace/lista" element={<MarketplaceLista />} />
        <Route path="marketplace/cadastrar" element={<MarketplaceCadastrar />} />
        <Route path="marketplace/detalhes" element={<MarketplaceDetalhes />} />

        {/* ===== CENTRAL DE COMUNICAÇÃO ===== */}
        <Route path="central-comunicacao" element={<CentralComunicacaoDashboard />} />
        <Route path="central-comunicacao/conversas" element={<CentralComunicacaoConversas />} />
        <Route path="central-comunicacao/grupos" element={<CentralComunicacaoGrupos />} />
        <Route path="central-comunicacao/comunicados" element={<CentralComunicacaoComunicados />} />
        <Route path="central-comunicacao/arquivos" element={<CentralComunicacaoArquivos />} />
        <Route path="central-comunicacao/historico" element={<CentralComunicacaoHistorico />} />
        <Route path="central-comunicacao/configuracoes" element={<CentralComunicacaoConfiguracoes />} />

        {/* ===== PORTAL DO FRANQUEADO ===== */}
        <Route path="portal-franqueado" element={<PortalFranqueado />} />
        <Route path="portal-franqueado/*" element={<PortalFranqueado />} />

        {/* ===== CENTRAL DE SUPORTE ===== */}
        <Route path="central-suporte" element={<CentralSuporte />} />

        {/* ===== IA INSIGHTS ===== */}
        <Route path="ia-insights" element={<IaInsights />} />

        {/* ===== CATEGORIAS DE SERVIÇO ===== */}
        <Route path="categorias-servico" element={<CategoriasServico />} />

        {/* ===== MULTI-EMPRESA ===== */}
        <Route path="multi-empresa" element={<MultiEmpresa />} />
        <Route path="multi-empresa/acessos-permissoes" element={<MultiEmpresa_AcessosPermissoes />} />
        <Route path="multi-empresa/configuracoes-empresas" element={<MultiEmpresa_ConfiguracoesEmpresas />} />
        <Route path="multi-empresa/empresas-cadastradas" element={<MultiEmpresa_EmpresasCadastradas />} />
        <Route path="multi-empresa/integracoes-multiplas" element={<MultiEmpresa_IntegracoesMultiplas />} />
        <Route path="multi-empresa/relatorios-gerenciais" element={<MultiEmpresa_RelatoriosGerenciais />} />

      </Route>
    </Routes>
  );
};

export default Router;
