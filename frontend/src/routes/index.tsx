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

import AcoesRapidas from "../modules/central-operacional-live/pages/acoes-rapidas";
import EncerrarCorrida from "../modules/central-operacional-live/pages/acoes-rapidas/encerrar-corrida";
import NotificarMotoristas from "../modules/central-operacional-live/pages/acoes-rapidas/notificar-motoristas";
import NotificarPassageiros from "../modules/central-operacional-live/pages/acoes-rapidas/notificar-passageiros";
import TransferirMotorista from "../modules/central-operacional-live/pages/acoes-rapidas/transferir-motorista";

import CorridasAoVivo from "../modules/central-operacional-live/pages/corridas-ao-vivo";
import CorridasEmAndamento from "../modules/central-operacional-live/pages/corridas-ao-vivo/em-andamento";
import CorridasEmBusca from "../modules/central-operacional-live/pages/corridas-ao-vivo/em-busca";
import CorridasEncerradas from "../modules/central-operacional-live/pages/corridas-ao-vivo/encerradas";
import CorridasCanceladas from "../modules/central-operacional-live/pages/corridas-ao-vivo/canceladas";

import EstatisticasTempoReal from "../modules/central-operacional-live/pages/estatisticas-tempo-real";
import CorridasPorMinuto from "../modules/central-operacional-live/pages/estatisticas-tempo-real/corridas-por-minuto";
import DemandaRegiao from "../modules/central-operacional-live/pages/estatisticas-tempo-real/demanda-regiao";
import MediaEspera from "../modules/central-operacional-live/pages/estatisticas-tempo-real/media-espera";

import MapaCalorGlobal from "../modules/central-operacional-live/pages/mapa-calor-global";
import MotoristasOnline from "../modules/central-operacional-live/pages/mapa-calor-global/motoristas-online";
import MotoristasOffline from "../modules/central-operacional-live/pages/mapa-calor-global/motoristas-offline";
import MotoristasOcupadosDisponiveis from "../modules/central-operacional-live/pages/mapa-calor-global/motoristas-ocupados-disponiveis";

/* ======================================================
   CORRIDAS TEMPO REAL
====================================================== */
import CorridasTempoReal from "../modules/corridas-tempo-real/pages";
import CorridasTempoRealBusca from "../modules/corridas-tempo-real/pages/corridas-em-busca";
import CorridasTempoRealAndamento from "../modules/corridas-tempo-real/pages/corridas-em-andamento";
import CorridasTempoRealCancelamentos from "../modules/corridas-tempo-real/pages/cancelamentos";
import CorridasTempoRealTransferencias from "../modules/corridas-tempo-real/pages/transferencias";
import CorridasTempoRealTrajeto from "../modules/corridas-tempo-real/pages/trajeto-ao-vivo";

/* ======================================================
   EXPANSÃO & VENDAS
====================================================== */
import ExpansaoVendas from "../modules/expansao-vendas/pages/ExpansaoVendas";

import Franquias from "../modules/expansao-vendas/pages/franquias";
import FranquiasCadastro from "../modules/expansao-vendas/pages/franquias/cadastro";
import FranquiasCobrancas from "../modules/expansao-vendas/pages/franquias/cobrancas";
import FranquiasPerformance from "../modules/expansao-vendas/pages/franquias/performance";
import PipelineVendas from "../modules/expansao-vendas/pages/franquias/pipeline-vendas";

import WhiteLabel from "../modules/expansao-vendas/pages/white-label";
import WhiteLabelClientesAtivos from "../modules/expansao-vendas/pages/white-label/clientes-ativos";
import WhiteLabelPlanos from "../modules/expansao-vendas/pages/white-label/planos";
import WhiteLabelSuporteDedicado from "../modules/expansao-vendas/pages/white-label/suporte-dedicado";

import MarketingCorporativo from "../modules/expansao-vendas/pages/marketing-corporativo";
import ProspecaoCorporativa from "../modules/expansao-vendas/pages/prospeccao-corporativa";

/* ======================================================
   CENTRAL DE ATENDIMENTO
====================================================== */
import CentralAtendimento from "../modules/central-atendimento/pages";

import PainelAtendimento from "../modules/central-atendimento/pages/painel-atendimento";
import PAChat from "../modules/central-atendimento/pages/painel-atendimento/chat";
import PATelefone from "../modules/central-atendimento/pages/painel-atendimento/telefone";
import PAWhatsApp from "../modules/central-atendimento/pages/painel-atendimento/whatsapp";

import CriarCorridaManualmente from "../modules/central-atendimento/pages/criar-corrida-manualmente";
import CCMBuscarPassageiro from "../modules/central-atendimento/pages/criar-corrida-manualmente/buscar-passageiro";
import CCMOrigemDestino from "../modules/central-atendimento/pages/criar-corrida-manualmente/origem-destino";
import CCMCategoria from "../modules/central-atendimento/pages/criar-corrida-manualmente/categoria";
import CCMObservacoes from "../modules/central-atendimento/pages/criar-corrida-manualmente/observacoes";
import CCMPagamento from "../modules/central-atendimento/pages/criar-corrida-manualmente/pagamento";
import CCMEscolherMotorista from "../modules/central-atendimento/pages/criar-corrida-manualmente/escolher-motorista";

import PainelCorridasCriadas from "../modules/central-atendimento/pages/painel-corridas-criadas";
import PCCEmEspera from "../modules/central-atendimento/pages/painel-corridas-criadas/em-espera";
import PCCEmAtendimento from "../modules/central-atendimento/pages/painel-corridas-criadas/em-atendimento";
import PCCFinalizadas from "../modules/central-atendimento/pages/painel-corridas-criadas/finalizadas";

import Operadores from "../modules/central-atendimento/pages/operadores";
import OperadoresCadastro from "../modules/central-atendimento/pages/operadores/cadastro";
import OperadoresPermissoes from "../modules/central-atendimento/pages/operadores/permissoes";
import OperadoresProdutividade from "../modules/central-atendimento/pages/operadores/produtividade";

import HistoricoChamadas from "../modules/central-atendimento/pages/historico-chamadas";

/* ======================================================
   RELATÓRIOS DE MOBILIDADE
====================================================== */
import RelatoriosMobilidade from "../modules/relatorios-mobilidade/pages";
import RM_MotoristasAtivos from "../modules/relatorios-mobilidade/pages/motoristas-ativos";
import RM_PassageirosAtivos from "../modules/relatorios-mobilidade/pages/passageiros-ativos";
import RM_TempoEspera from "../modules/relatorios-mobilidade/pages/tempo-espera";
import RM_OfertaDemanda from "../modules/relatorios-mobilidade/pages/oferta-demanda";
import RM_Dinamica from "../modules/relatorios-mobilidade/pages/dinamica";
import RM_CategoriasMaisUsadas from "../modules/relatorios-mobilidade/pages/categorias-mais-usadas";
import RM_RegioesMaisQuentes from "../modules/relatorios-mobilidade/pages/regioes-mais-quentes";

/* ======================================================
   MOTORISTAS
====================================================== */
import Motoristas from "../modules/motoristas/pages";
import MotoristasOnlinePage from "../modules/motoristas/pages/motoristas-online";
import MotoristasOfflinePage from "../modules/motoristas/pages/motoristas-offline";
import ListaMotoristas from "../modules/motoristas/pages/lista-motoristas";
import DocumentacaoMotorista from "../modules/motoristas/pages/documentacao";
import HistoricoCorridas from "../modules/motoristas/pages/historico-corridas";
import AvaliacoesMotorista from "../modules/motoristas/pages/avaliacoes";
import PenalidadesMotorista from "../modules/motoristas/pages/penalidades";
import AguardandoCorrida from "../modules/motoristas/pages/aguardando-corrida";

/* ======================================================
   PASSAGEIROS
====================================================== */
import Passageiros from "../modules/passageiros/pages";
import ListaPassageiros from "../modules/passageiros/pages/lista-passageiros";
import AvaliacaoExperiencia from "../modules/passageiros/pages/avaliacao-experiencia";
import PassageirosBloqueados from "../modules/passageiros/pages/bloqueados";
import HistoricoCorridasPassageiro from "../modules/passageiros/pages/historico-corridas";
import ReembolsosCancelamentos from "../modules/passageiros/pages/reembolsos-cancelamentos";
import SuporteSAC from "../modules/passageiros/pages/suporte-sac";

/* ======================================================
   VEÍCULOS
====================================================== */
import Veiculos from "../modules/veiculos/pages";
import CadastroGeral from "../modules/veiculos/pages/cadastro-geral";
import CategoriasAssociadas from "../modules/veiculos/pages/categorias-associadas";
import DocumentacaoVeiculo from "../modules/veiculos/pages/documentacao";
import FotosVeiculo from "../modules/veiculos/pages/fotos";
import SituacaoVeiculo from "../modules/veiculos/pages/situacao";
import Vistorias from "../modules/veiculos/pages/vistorias";
import HistoricoUso from "../modules/veiculos/pages/historico-uso";
import SegurosProtecao from "../modules/veiculos/pages/seguros-protecao";
import Incidentes from "../modules/veiculos/pages/incidentes";

/* ======================================================
   CATEGORIAS
====================================================== */
import CategoriasMain from "../modules/categorias/pages";
import CriarCategoriaMain from "../modules/categorias/pages/criar-categoria";
import EditarCategoriaMain from "../modules/categorias/pages/editar-categoria";
import ExcluirCategoriaMain from "../modules/categorias/pages/excluir-categoria";
import AtributosCategoria from "../modules/categorias/pages/atributos";
import AtivarDesativarCategoria from "../modules/categorias/pages/ativar-desativar";
import AtribuirPrecoCategoria from "../modules/categorias/pages/atribuir-preco";
import AtribuirCidadesCategoria from "../modules/categorias/pages/atribuir-cidades";
import AtribuirDisponibilidadeCategoria from "../modules/categorias/pages/atribuir-disponibilidade";
import AtribuirTarifasCategoria from "../modules/categorias/pages/atribuir-tarifas";

/* ======================================================
   TARIFAS & PREÇOS
====================================================== */
import TarifasPrecos from "../modules/tarifas-precos/pages";
import TarifasBase from "../modules/tarifas-precos/pages/tarifas-base";
import TarifasCidade from "../modules/tarifas-precos/pages/tarifas-cidade";
import TarifasRegiao from "../modules/tarifas-precos/pages/tarifas-regiao";
import TarifasHorario from "../modules/tarifas-precos/pages/tarifas-horario";
import TarifasEspeciais from "../modules/tarifas-precos/pages/tarifas-especiais";
import PlanosCobranca from "../modules/tarifas-precos/pages/planos-cobranca";

/* ======================================================
   DINÂMICA
====================================================== */
import Dinamica from "../modules/dinamica/pages";
import HeatmapDemanda from "../modules/dinamica/pages/heatmap-demanda";
import Multiplicadores from "../modules/dinamica/pages/multiplicadores";
import RegrasAutomaticas from "../modules/dinamica/pages/regras-automaticas";
import EventosEspeciais from "../modules/dinamica/pages/eventos-especiais";

/* ======================================================
   OPERAÇÕES & UNIDADES
====================================================== */
import OperacoesUnidades from "../modules/operacoes-unidades/pages/OperacoesUnidades";

import ConfiguracoesUnidade from "../modules/operacoes-unidades/pages/configuracoes-unidade";

import Monitoramento from "../modules/operacoes-unidades/pages/monitoramento";
import AlertasTecnicos from "../modules/operacoes-unidades/pages/monitoramento/alertas-tecnicos";
import LogsMonitoramento from "../modules/operacoes-unidades/pages/monitoramento/logs";
import StatusPlataformas from "../modules/operacoes-unidades/pages/monitoramento/status-plataformas";

import SuporteMaster from "../modules/operacoes-unidades/pages/suporte-master";
import SuporteMasterSLA from "../modules/operacoes-unidades/pages/suporte-master/sla";
import SuporteMasterTickets from "../modules/operacoes-unidades/pages/suporte-master/tickets";
import SuporteMasterBaseConhecimento from "../modules/operacoes-unidades/pages/suporte-master/base-conhecimento";

import UnidadesProprias from "../modules/operacoes-unidades/pages/unidades-proprias";
import UnidadesPainel from "../modules/operacoes-unidades/pages/unidades-proprias/painel";
import UnidadesRelatorios from "../modules/operacoes-unidades/pages/unidades-proprias/relatorios";
import UnidadesComparativos from "../modules/operacoes-unidades/pages/unidades-proprias/comparativos";

/* ======================================================
   FINANCEIRO & FISCAL
====================================================== */
import FinanceiroFiscal from "../modules/financeiro-fiscal/pages/FinanceiroFiscal";

import Financeiro from "../modules/financeiro-fiscal/pages/financeiro";
import ContasPagarReceber from "../modules/financeiro-fiscal/pages/financeiro/contas-pagar-receber";
import DreBalanco from "../modules/financeiro-fiscal/pages/financeiro/dre-balanco";
import FaturamentoGeral from "../modules/financeiro-fiscal/pages/financeiro/faturamento-geral";
import FluxoCaixa from "../modules/financeiro-fiscal/pages/financeiro/fluxo-caixa";
import ProjecoesFinanceiras from "../modules/financeiro-fiscal/pages/financeiro/projecoes";

import Cobrancas from "../modules/financeiro-fiscal/pages/cobranca";

import Repasses from "../modules/financeiro-fiscal/pages/repasses";
import RepasseMotoristas from "../modules/financeiro-fiscal/pages/repasses/repasse-motoristas";
import RepasseFranquias from "../modules/financeiro-fiscal/pages/repasses/repasse-franquias";
import RepasseWhiteLabel from "../modules/financeiro-fiscal/pages/repasses/repasse-white-label";
import AjustesAutomaticos from "../modules/financeiro-fiscal/pages/repasses/ajustes-automaticos";

import FiscalContabil from "../modules/financeiro-fiscal/pages/fiscal-contabil";
import IntegracoesContabeis from "../modules/financeiro-fiscal/pages/fiscal-contabil/integracoes-contabeis";
import NFE from "../modules/financeiro-fiscal/pages/fiscal-contabil/nfe";
import ObrigacoesAcessorias from "../modules/financeiro-fiscal/pages/fiscal-contabil/obrigacoes-acessorias";

/* ======================================================
   JURÍDICO & CONTRATOS
====================================================== */
import JuridicoContratos from "../modules/juridico-contratos/pages/JuridicoContratos";

import Juridico from "../modules/juridico-contratos/pages/juridico";
import ModelosContrato from "../modules/juridico-contratos/pages/modelos-contrato";
import ContratosAssinados from "../modules/juridico-contratos/pages/contratos-assinados";
import DocumentosOficiais from "../modules/juridico-contratos/pages/documentos-oficiais";
import ProcessosJudiciais from "../modules/juridico-contratos/pages/processos";
import Aditivos from "../modules/juridico-contratos/pages/aditivos";
import Inpi from "../modules/juridico-contratos/pages/inpi";
import Compliance from "../modules/juridico-contratos/pages/compliance";

/* ======================================================
   RECURSOS HUMANOS
====================================================== */
import RecursosHumanos from "../modules/recursos-humanos/pages";
import Colaboradores from "../modules/recursos-humanos/pages/colaboradores";
import ContratosRH from "../modules/recursos-humanos/pages/contratos";
import FolhaPagamento from "../modules/recursos-humanos/pages/folha-pagamento";
import PontoFerias from "../modules/recursos-humanos/pages/ponto-ferias";
import Organograma from "../modules/recursos-humanos/pages/organograma";
import CompetenciasMetas from "../modules/recursos-humanos/pages/competencias-metas";

/* ======================================================
   SEGURANÇA & RISCO
====================================================== */
import SegurancaRisco from "../modules/seguranca-risco/pages";
import VerificacaoFacial from "../modules/seguranca-risco/pages/verificacao-facial";
import Fraude from "../modules/seguranca-risco/pages/fraude";
import Riscos from "../modules/seguranca-risco/pages/riscos";
import RelatoriosIncidentes from "../modules/seguranca-risco/pages/relatorios-incidentes";

/* ======================================================
   AUDITORIA DE CORRIDAS
====================================================== */
import AuditoriaCorridas from "../modules/auditoria-corridas/pages";
import MotoristasAtivos from "../modules/auditoria-corridas/pages/motoristas-ativos";
import PassageirosAtivos from "../modules/auditoria-corridas/pages/passageiros-ativos";
import TempoEspera from "../modules/auditoria-corridas/pages/tempo-espera";
import OfertaDemanda from "../modules/auditoria-corridas/pages/oferta-demanda";
import DinamicaAuditoria from "../modules/auditoria-corridas/pages/dinamica";
import CategoriasMaisUsadas from "../modules/auditoria-corridas/pages/categorias-mais-usadas";
import RegioesMaisQuentes from "../modules/auditoria-corridas/pages/regioes-mais-quentes";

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
import Contabilidade from "../modules/contabilidade/pages";
import Contabilidade_ComprovantesPagamentos from "../modules/contabilidade/pages/comprovantes-pagamentos";
import Contabilidade_DocumentosFiscais from "../modules/contabilidade/pages/documentos-fiscais";
import Contabilidade_FaturamentoMensal from "../modules/contabilidade/pages/faturamento-mensal";
import Contabilidade_RelatoriosImpostos from "../modules/contabilidade/pages/relatorios-impostos";
import Contabilidade_Exportacoes from "../modules/contabilidade/pages/exportacoes";

/* ======================================================
   CIDADES
====================================================== */
import CidadesIndex from "../modules/cidades/pages";
import CriarCidade from "../modules/cidades/pages/criar";
import EditarCidade from "../modules/cidades/pages/editar";
import AtivarDesativarCidade from "../modules/cidades/pages/ativar-desativar";
import TransferirCidade from "../modules/cidades/pages/transferir";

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
   IA LOGS (em dinamica)
====================================================== */
import IaLogs from "../modules/dinamica/pages/ia-logs";

/* ======================================================
   ROYALTY (em franquias)
====================================================== */
import RoyaltyFranquias from "../modules/expansao-vendas/pages/franquias/royalty";

/* ======================================================
   INTERNACIONALIZAÇÃO
====================================================== */
import Internacionalizacao from "../modules/sistema-configuracoes/pages/internacionalizacao";

/* ======================================================
   PAGAMENTOS + CARTEIRAS
====================================================== */
import Pagamentos from "../modules/financeiro-fiscal/pages/pagamentos";
import Carteiras from "../modules/financeiro-fiscal/pages/carteiras";
import CarteiraSaldo from "../modules/financeiro-fiscal/pages/carteiras/saldo";
import CarteiraTransacoes from "../modules/financeiro-fiscal/pages/carteiras/transacoes";
import CarteiraSaques from "../modules/financeiro-fiscal/pages/carteiras/saques";

/* ======================================================
   MFA + NOTIFICAÇÕES
====================================================== */
import MFAConfig from "../modules/sistema-configuracoes/pages/gestao-acesso/mfa";
import Notificacoes from "../modules/sistema-configuracoes/pages/notificacoes";

/* ======================================================
   LEADS DO SITE INSTITUCIONAL
====================================================== */
import Leads from "../modules/leads/pages";

/* ======================================================
   PORTAL DO FRANQUEADO
====================================================== */
import PortalFranqueado from "../modules/portal-franqueado";

/* ======================================================
   MENSAGENS INTERNAS
====================================================== */
import MensagensPage from "../modules/mensagens";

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
        <Route path="central-operacional-live/acoes-rapidas" element={<AcoesRapidas />} />
        <Route path="central-operacional-live/acoes-rapidas/encerrar-corrida" element={<EncerrarCorrida />} />
        <Route path="central-operacional-live/acoes-rapidas/notificar-motoristas" element={<NotificarMotoristas />} />
        <Route path="central-operacional-live/acoes-rapidas/notificar-passageiros" element={<NotificarPassageiros />} />
        <Route path="central-operacional-live/acoes-rapidas/transferir-motorista" element={<TransferirMotorista />} />

        <Route path="central-operacional-live/corridas-ao-vivo" element={<CorridasAoVivo />} />
        <Route path="central-operacional-live/corridas-ao-vivo/em-andamento" element={<CorridasEmAndamento />} />
        <Route path="central-operacional-live/corridas-ao-vivo/em-busca" element={<CorridasEmBusca />} />
        <Route path="central-operacional-live/corridas-ao-vivo/encerradas" element={<CorridasEncerradas />} />
        <Route path="central-operacional-live/corridas-ao-vivo/canceladas" element={<CorridasCanceladas />} />

        <Route path="central-operacional-live/estatisticas-tempo-real" element={<EstatisticasTempoReal />} />
        <Route path="central-operacional-live/estatisticas-tempo-real/corridas-por-minuto" element={<CorridasPorMinuto />} />
        <Route path="central-operacional-live/estatisticas-tempo-real/demanda-regiao" element={<DemandaRegiao />} />
        <Route path="central-operacional-live/estatisticas-tempo-real/media-espera" element={<MediaEspera />} />

        <Route path="central-operacional-live/mapa-calor-global" element={<MapaCalorGlobal />} />
        <Route path="central-operacional-live/mapa-calor-global/motoristas-online" element={<MotoristasOnline />} />
        <Route path="central-operacional-live/mapa-calor-global/motoristas-offline" element={<MotoristasOffline />} />
        <Route path="central-operacional-live/mapa-calor-global/motoristas-ocupados-disponiveis" element={<MotoristasOcupadosDisponiveis />} />

        {/* ===== CORRIDAS TEMPO REAL ===== */}
        <Route path="corridas-tempo-real" element={<CorridasTempoReal />} />
        <Route path="corridas-tempo-real/corridas-em-busca" element={<CorridasTempoRealBusca />} />
        <Route path="corridas-tempo-real/corridas-em-andamento" element={<CorridasTempoRealAndamento />} />
        <Route path="corridas-tempo-real/cancelamentos" element={<CorridasTempoRealCancelamentos />} />
        <Route path="corridas-tempo-real/transferencias" element={<CorridasTempoRealTransferencias />} />
        <Route path="corridas-tempo-real/trajeto-ao-vivo" element={<CorridasTempoRealTrajeto />} />

        {/* ===== EXPANSÃO & VENDAS ===== */}
        <Route path="expansao-vendas" element={<ExpansaoVendas />} />
        <Route path="expansao-vendas/franquias" element={<Franquias />} />
        <Route path="expansao-vendas/franquias/cadastro" element={<FranquiasCadastro />} />
        <Route path="expansao-vendas/franquias/cobrancas" element={<FranquiasCobrancas />} />
        <Route path="expansao-vendas/franquias/performance" element={<FranquiasPerformance />} />
        <Route path="expansao-vendas/franquias/pipeline-vendas" element={<PipelineVendas />} />
        <Route path="expansao-vendas/franquias/royalty" element={<RoyaltyFranquias />} />

        <Route path="expansao-vendas/white-label" element={<WhiteLabel />} />
        <Route path="expansao-vendas/white-label/clientes-ativos" element={<WhiteLabelClientesAtivos />} />
        <Route path="expansao-vendas/white-label/planos" element={<WhiteLabelPlanos />} />
        <Route path="expansao-vendas/white-label/suporte-dedicado" element={<WhiteLabelSuporteDedicado />} />

        <Route path="expansao-vendas/marketing-corporativo" element={<MarketingCorporativo />} />
        <Route path="expansao-vendas/prospeccao-corporativa" element={<ProspecaoCorporativa />} />

        {/* ===== CENTRAL DE ATENDIMENTO ===== */}
        <Route path="central-atendimento" element={<CentralAtendimento />} />

        <Route path="central-atendimento/painel-atendimento" element={<PainelAtendimento />} />
        <Route path="central-atendimento/painel-atendimento/chat" element={<PAChat />} />
        <Route path="central-atendimento/painel-atendimento/telefone" element={<PATelefone />} />
        <Route path="central-atendimento/painel-atendimento/whatsapp" element={<PAWhatsApp />} />

        <Route path="central-atendimento/criar-corrida-manualmente" element={<CriarCorridaManualmente />} />
        <Route path="central-atendimento/criar-corrida-manualmente/buscar-passageiro" element={<CCMBuscarPassageiro />} />
        <Route path="central-atendimento/criar-corrida-manualmente/origem-destino" element={<CCMOrigemDestino />} />
        <Route path="central-atendimento/criar-corrida-manualmente/categoria" element={<CCMCategoria />} />
        <Route path="central-atendimento/criar-corrida-manualmente/observacoes" element={<CCMObservacoes />} />
        <Route path="central-atendimento/criar-corrida-manualmente/pagamento" element={<CCMPagamento />} />
        <Route path="central-atendimento/criar-corrida-manualmente/escolher-motorista" element={<CCMEscolherMotorista />} />

        <Route path="central-atendimento/painel-corridas-criadas" element={<PainelCorridasCriadas />} />
        <Route path="central-atendimento/painel-corridas-criadas/em-espera" element={<PCCEmEspera />} />
        <Route path="central-atendimento/painel-corridas-criadas/em-atendimento" element={<PCCEmAtendimento />} />
        <Route path="central-atendimento/painel-corridas-criadas/finalizadas" element={<PCCFinalizadas />} />

        <Route path="central-atendimento/operadores" element={<Operadores />} />
        <Route path="central-atendimento/operadores/cadastro" element={<OperadoresCadastro />} />
        <Route path="central-atendimento/operadores/permissoes" element={<OperadoresPermissoes />} />
        <Route path="central-atendimento/operadores/produtividade" element={<OperadoresProdutividade />} />

        <Route path="central-atendimento/historico-chamadas" element={<HistoricoChamadas />} />

        {/* ===== RELATÓRIOS DE MOBILIDADE ===== */}
        <Route path="relatorios-mobilidade" element={<RelatoriosMobilidade />} />
        <Route path="relatorios-mobilidade/motoristas-ativos" element={<RM_MotoristasAtivos />} />
        <Route path="relatorios-mobilidade/passageiros-ativos" element={<RM_PassageirosAtivos />} />
        <Route path="relatorios-mobilidade/tempo-espera" element={<RM_TempoEspera />} />
        <Route path="relatorios-mobilidade/oferta-demanda" element={<RM_OfertaDemanda />} />
        <Route path="relatorios-mobilidade/dinamica" element={<RM_Dinamica />} />
        <Route path="relatorios-mobilidade/categorias-mais-usadas" element={<RM_CategoriasMaisUsadas />} />
        <Route path="relatorios-mobilidade/regioes-mais-quentes" element={<RM_RegioesMaisQuentes />} />

        {/* ===== MOTORISTAS ===== */}
        <Route path="motoristas" element={<Motoristas />} />
        <Route path="motoristas/motoristas-online" element={<MotoristasOnlinePage />} />
        <Route path="motoristas/motoristas-offline" element={<MotoristasOfflinePage />} />
        <Route path="motoristas/lista-motoristas" element={<ListaMotoristas />} />
        <Route path="motoristas/documentacao" element={<DocumentacaoMotorista />} />
        <Route path="motoristas/historico-corridas" element={<HistoricoCorridas />} />
        <Route path="motoristas/avaliacoes" element={<AvaliacoesMotorista />} />
        <Route path="motoristas/penalidades" element={<PenalidadesMotorista />} />
        <Route path="motoristas/aguardando-corrida" element={<AguardandoCorrida />} />

        {/* ===== PASSAGEIROS ===== */}
        <Route path="passageiros" element={<Passageiros />} />
        <Route path="passageiros/lista-passageiros" element={<ListaPassageiros />} />
        <Route path="passageiros/avaliacao-experiencia" element={<AvaliacaoExperiencia />} />
        <Route path="passageiros/bloqueados" element={<PassageirosBloqueados />} />
        <Route path="passageiros/historico-corridas" element={<HistoricoCorridasPassageiro />} />
        <Route path="passageiros/reembolsos-cancelamentos" element={<ReembolsosCancelamentos />} />
        <Route path="passageiros/suporte-sac" element={<SuporteSAC />} />

        {/* ===== VEÍCULOS ===== */}
        <Route path="veiculos" element={<Veiculos />} />
        <Route path="veiculos/cadastro-geral" element={<CadastroGeral />} />
        <Route path="veiculos/categorias-associadas" element={<CategoriasAssociadas />} />
        <Route path="veiculos/documentacao" element={<DocumentacaoVeiculo />} />
        <Route path="veiculos/fotos" element={<FotosVeiculo />} />
        <Route path="veiculos/situacao" element={<SituacaoVeiculo />} />
        <Route path="veiculos/vistorias" element={<Vistorias />} />
        <Route path="veiculos/historico-uso" element={<HistoricoUso />} />
        <Route path="veiculos/seguros-protecao" element={<SegurosProtecao />} />
        <Route path="veiculos/incidentes" element={<Incidentes />} />

        {/* ===== CATEGORIAS ===== */}
        <Route path="categorias" element={<CategoriasMain />} />
        <Route path="categorias/criar-categoria" element={<CriarCategoriaMain />} />
        <Route path="categorias/editar-categoria" element={<EditarCategoriaMain />} />
        <Route path="categorias/excluir-categoria" element={<ExcluirCategoriaMain />} />
        <Route path="categorias/atributos" element={<AtributosCategoria />} />
        <Route path="categorias/ativar-desativar" element={<AtivarDesativarCategoria />} />
        <Route path="categorias/atribuir-preco" element={<AtribuirPrecoCategoria />} />
        <Route path="categorias/atribuir-cidades" element={<AtribuirCidadesCategoria />} />
        <Route path="categorias/atribuir-disponibilidade" element={<AtribuirDisponibilidadeCategoria />} />
        <Route path="categorias/atribuir-tarifas" element={<AtribuirTarifasCategoria />} />

        {/* ===== TARIFAS & PREÇOS ===== */}
        <Route path="tarifas-precos" element={<TarifasPrecos />} />
        <Route path="tarifas-precos/tarifas-base" element={<TarifasBase />} />
        <Route path="tarifas-precos/tarifas-cidade" element={<TarifasCidade />} />
        <Route path="tarifas-precos/tarifas-regiao" element={<TarifasRegiao />} />
        <Route path="tarifas-precos/tarifas-horario" element={<TarifasHorario />} />
        <Route path="tarifas-precos/tarifas-especiais" element={<TarifasEspeciais />} />
        <Route path="tarifas-precos/planos-cobranca" element={<PlanosCobranca />} />

        {/* ===== DINÂMICA ===== */}
        <Route path="dinamica" element={<Dinamica />} />
        <Route path="dinamica/heatmap-demanda" element={<HeatmapDemanda />} />
        <Route path="dinamica/multiplicadores" element={<Multiplicadores />} />
        <Route path="dinamica/regras-automaticas" element={<RegrasAutomaticas />} />
        <Route path="dinamica/eventos-especiais" element={<EventosEspeciais />} />
        <Route path="dinamica/ia-logs" element={<IaLogs />} />

        {/* ===== OPERAÇÕES & UNIDADES ===== */}
        <Route path="operacoes-unidades" element={<OperacoesUnidades />} />
        <Route path="operacoes-unidades/configuracoes-unidade" element={<ConfiguracoesUnidade />} />
        <Route path="operacoes-unidades/monitoramento" element={<Monitoramento />} />
        <Route path="operacoes-unidades/monitoramento/alertas-tecnicos" element={<AlertasTecnicos />} />
        <Route path="operacoes-unidades/monitoramento/logs" element={<LogsMonitoramento />} />
        <Route path="operacoes-unidades/monitoramento/status-plataformas" element={<StatusPlataformas />} />
        <Route path="operacoes-unidades/suporte-master" element={<SuporteMaster />} />
        <Route path="operacoes-unidades/suporte-master/sla" element={<SuporteMasterSLA />} />
        <Route path="operacoes-unidades/suporte-master/tickets" element={<SuporteMasterTickets />} />
        <Route path="operacoes-unidades/suporte-master/base-conhecimento" element={<SuporteMasterBaseConhecimento />} />
        <Route path="operacoes-unidades/unidades-proprias" element={<UnidadesProprias />} />
        <Route path="operacoes-unidades/unidades-proprias/painel" element={<UnidadesPainel />} />
        <Route path="operacoes-unidades/unidades-proprias/relatorios" element={<UnidadesRelatorios />} />
        <Route path="operacoes-unidades/unidades-proprias/comparativos" element={<UnidadesComparativos />} />

        {/* ===== FINANCEIRO & FISCAL ===== */}
        <Route path="financeiro-fiscal" element={<FinanceiroFiscal />} />
        <Route path="financeiro-fiscal/financeiro" element={<Financeiro />} />
        <Route path="financeiro-fiscal/financeiro/contas-pagar-receber" element={<ContasPagarReceber />} />
        <Route path="financeiro-fiscal/financeiro/dre-balanco" element={<DreBalanco />} />
        <Route path="financeiro-fiscal/financeiro/faturamento-geral" element={<FaturamentoGeral />} />
        <Route path="financeiro-fiscal/financeiro/fluxo-caixa" element={<FluxoCaixa />} />
        <Route path="financeiro-fiscal/financeiro/projecoes" element={<ProjecoesFinanceiras />} />

        <Route path="financeiro-fiscal/cobranca" element={<Cobrancas />} />

        <Route path="financeiro-fiscal/repasses" element={<Repasses />} />
        <Route path="financeiro-fiscal/repasses/repasse-motoristas" element={<RepasseMotoristas />} />
        <Route path="financeiro-fiscal/repasses/repasse-franquias" element={<RepasseFranquias />} />
        <Route path="financeiro-fiscal/repasses/repasse-white-label" element={<RepasseWhiteLabel />} />
        <Route path="financeiro-fiscal/repasses/ajustes-automaticos" element={<AjustesAutomaticos />} />

        <Route path="financeiro-fiscal/fiscal-contabil" element={<FiscalContabil />} />
        <Route path="financeiro-fiscal/fiscal-contabil/integracoes-contabeis" element={<IntegracoesContabeis />} />
        <Route path="financeiro-fiscal/fiscal-contabil/nfe" element={<NFE />} />
        <Route path="financeiro-fiscal/fiscal-contabil/obrigacoes-acessorias" element={<ObrigacoesAcessorias />} />

        <Route path="financeiro-fiscal/pagamentos" element={<Pagamentos />} />
        <Route path="financeiro-fiscal/carteiras" element={<Carteiras />} />
        <Route path="financeiro-fiscal/carteiras/saldo" element={<CarteiraSaldo />} />
        <Route path="financeiro-fiscal/carteiras/transacoes" element={<CarteiraTransacoes />} />
        <Route path="financeiro-fiscal/carteiras/saques" element={<CarteiraSaques />} />

        {/* ===== JURÍDICO & CONTRATOS ===== */}
        <Route path="juridico-contratos" element={<JuridicoContratos />} />
        <Route path="juridico-contratos/juridico" element={<Juridico />} />
        <Route path="juridico-contratos/modelos-contrato" element={<ModelosContrato />} />
        <Route path="juridico-contratos/contratos-assinados" element={<ContratosAssinados />} />
        <Route path="juridico-contratos/documentos-oficiais" element={<DocumentosOficiais />} />
        <Route path="juridico-contratos/processos" element={<ProcessosJudiciais />} />
        <Route path="juridico-contratos/aditivos" element={<Aditivos />} />
        <Route path="juridico-contratos/inpi" element={<Inpi />} />
        <Route path="juridico-contratos/compliance" element={<Compliance />} />

        {/* ===== RECURSOS HUMANOS ===== */}
        <Route path="recursos-humanos" element={<RecursosHumanos />} />
        <Route path="recursos-humanos/colaboradores" element={<Colaboradores />} />
        <Route path="recursos-humanos/contratos" element={<ContratosRH />} />
        <Route path="recursos-humanos/folha-pagamento" element={<FolhaPagamento />} />
        <Route path="recursos-humanos/ponto-ferias" element={<PontoFerias />} />
        <Route path="recursos-humanos/organograma" element={<Organograma />} />
        <Route path="recursos-humanos/competencias-metas" element={<CompetenciasMetas />} />

        {/* ===== SEGURANÇA & RISCO ===== */}
        <Route path="seguranca-risco" element={<SegurancaRisco />} />
        <Route path="seguranca-risco/verificacao-facial" element={<VerificacaoFacial />} />
        <Route path="seguranca-risco/fraude" element={<Fraude />} />
        <Route path="seguranca-risco/riscos" element={<Riscos />} />
        <Route path="seguranca-risco/relatorios-incidentes" element={<RelatoriosIncidentes />} />
        <Route path="seguranca-risco/siem-eventos" element={<SiemEventos />} />
        <Route path="seguranca-risco/siem-dashboard" element={<SiemDashboard />} />

        {/* ===== AUDITORIA DE CORRIDAS ===== */}
        <Route path="auditoria-corridas" element={<AuditoriaCorridas />} />
        <Route path="auditoria-corridas/motoristas-ativos" element={<MotoristasAtivos />} />
        <Route path="auditoria-corridas/passageiros-ativos" element={<PassageirosAtivos />} />
        <Route path="auditoria-corridas/tempo-espera" element={<TempoEspera />} />
        <Route path="auditoria-corridas/oferta-demanda" element={<OfertaDemanda />} />
        <Route path="auditoria-corridas/dinamica" element={<DinamicaAuditoria />} />
        <Route path="auditoria-corridas/categorias-mais-usadas" element={<CategoriasMaisUsadas />} />
        <Route path="auditoria-corridas/regioes-mais-quentes" element={<RegioesMaisQuentes />} />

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
        <Route path="contabilidade" element={<Contabilidade />} />
        <Route path="contabilidade/comprovantes-pagamentos" element={<Contabilidade_ComprovantesPagamentos />} />
        <Route path="contabilidade/documentos-fiscais" element={<Contabilidade_DocumentosFiscais />} />
        <Route path="contabilidade/faturamento-mensal" element={<Contabilidade_FaturamentoMensal />} />
        <Route path="contabilidade/relatorios-impostos" element={<Contabilidade_RelatoriosImpostos />} />
        <Route path="contabilidade/exportacoes" element={<Contabilidade_Exportacoes />} />

        {/* ===== CIDADES ===== */}
        <Route path="cidades" element={<CidadesIndex />}>
          <Route path="criar" element={<CriarCidade />} />
          <Route path="editar" element={<EditarCidade />} />
          <Route path="ativar-desativar" element={<AtivarDesativarCidade />} />
          <Route path="transferir" element={<TransferirCidade />} />
        </Route>

        {/* ===== CUPONS & PROMOÇÕES ===== */}
        <Route path="cupons" element={<CuponsPage />} />

        {/* ===== MARKETPLACE ===== */}
        <Route path="marketplace" element={<Marketplace />} />
        <Route path="marketplace/lista" element={<MarketplaceLista />} />
        <Route path="marketplace/cadastrar" element={<MarketplaceCadastrar />} />
        <Route path="marketplace/detalhes" element={<MarketplaceDetalhes />} />

        {/* ===== LEADS DO SITE ===== */}
        <Route path="leads" element={<Leads />} />

        {/* ===== MENSAGENS INTERNAS ===== */}
        <Route path="mensagens" element={<MensagensPage />} />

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
