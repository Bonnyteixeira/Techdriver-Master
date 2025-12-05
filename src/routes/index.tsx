// src/routes/index.tsx
import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import App from "../App";

/* ======================================================
   🔵 DASHBOARD CORPORATIVO
====================================================== */
import DashboardCorporativo from "../modules/dashboard-corporativo/pages/DashboardCorporativo";
import ResumoFinanceiro from "../modules/dashboard-corporativo/pages/resumo-financeiro";
import MapaExpansao from "../modules/dashboard-corporativo/pages/mapa-expansao";
import AlertasSistema from "../modules/dashboard-corporativo/pages/alertas-sistema";
import IndicadoresMobilidade from "../modules/dashboard-corporativo/pages/indicadores-mobilidade";
import HeatmapResumido from "../modules/dashboard-corporativo/pages/heatmap-resumido";

/* ======================================================
   🔵 EXPANSÃO & VENDAS
====================================================== */
import ExpansaoVendas from "../modules/expansao-vendas/pages/ExpansaoVendas";
import Franquias from "../modules/expansao-vendas/pages/franquias";
import WhiteLabel from "../modules/expansao-vendas/pages/white-label";
import MarketingCorporativo from "../modules/expansao-vendas/pages/marketing-corporativo";
import ProspecaoCorporativa from "../modules/expansao-vendas/pages/prospeccao-corporativa";

/* ======================================================
   🔵 OPERAÇÕES & UNIDADES
====================================================== */
import OperacoesUnidades from "../modules/operacoes-unidades/pages/OperacoesUnidades";

/* Subpáginas principais */
import UnidadesProprias from "../modules/operacoes-unidades/pages/unidades-proprias";
import SuporteMaster from "../modules/operacoes-unidades/pages/suporte-master";
import Monitoramento from "../modules/operacoes-unidades/pages/monitoramento";
import ConfiguracoesUnidade from "../modules/operacoes-unidades/pages/configuracoes-unidade";

/* Subpáginas internas — Unidades Próprias */
import PainelUnidade from "../modules/operacoes-unidades/pages/unidades-proprias/painel";
import RelatoriosUnidade from "../modules/operacoes-unidades/pages/unidades-proprias/relatorios";
import ComparativosUnidade from "../modules/operacoes-unidades/pages/unidades-proprias/comparativos";

/* Subpáginas internas — Suporte Master */
import Tickets from "../modules/operacoes-unidades/pages/suporte-master/tickets";
import BaseConhecimento from "../modules/operacoes-unidades/pages/suporte-master/base-conhecimento";
import SLA from "../modules/operacoes-unidades/pages/suporte-master/sla";

/* Subpáginas internas — Monitoramento */
import StatusPlataformas from "../modules/operacoes-unidades/pages/monitoramento/status-plataformas";
import Logs from "../modules/operacoes-unidades/pages/monitoramento/logs";
import AlertasTecnicos from "../modules/operacoes-unidades/pages/monitoramento/alertas-tecnicos";

/* ======================================================
   🔵 FINANCEIRO & FISCAL
====================================================== */
import FinanceiroFiscal from "../modules/financeiro-fiscal/pages/FinanceiroFiscal";

/* Subpáginas principais */
import Financeiro from "../modules/financeiro-fiscal/pages/financeiro";
import Repasses from "../modules/financeiro-fiscal/pages/repasses";
import FiscalContabil from "../modules/financeiro-fiscal/pages/fiscal-contabil";
import Cobranca from "../modules/financeiro-fiscal/pages/cobranca";

/* Subpáginas internas — Financeiro */
import FluxoCaixa from "../modules/financeiro-fiscal/pages/financeiro/fluxo-caixa";
import ContasPagarReceber from "../modules/financeiro-fiscal/pages/financeiro/contas-pagar-receber";
import DreBalanco from "../modules/financeiro-fiscal/pages/financeiro/dre-balanco";
import Projecoes from "../modules/financeiro-fiscal/pages/financeiro/projecoes";
import FaturamentoGeral from "../modules/financeiro-fiscal/pages/financeiro/faturamento-geral";

/* Subpáginas internas — Repasses */
import RepasseMotoristas from "../modules/financeiro-fiscal/pages/repasses/repasse-motoristas";
import RepasseFranquias from "../modules/financeiro-fiscal/pages/repasses/repasse-franquias";
import RepasseWhiteLabel from "../modules/financeiro-fiscal/pages/repasses/repasse-white-label";
import AjustesAutomaticos from "../modules/financeiro-fiscal/pages/repasses/ajustes-automaticos";

/* Subpáginas internas — Fiscal & Contábil */
import NFe from "../modules/financeiro-fiscal/pages/fiscal-contabil/nfe";
import IntegracoesContabeis from "../modules/financeiro-fiscal/pages/fiscal-contabil/integracoes-contabeis";
import ObrigacoesAcessorias from "../modules/financeiro-fiscal/pages/fiscal-contabil/obrigacoes-acessorias";

const Router: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<App />}>

        {/* REDIRECIONAMENTO */}
        <Route index element={<Navigate to="dashboard-corporativo" />} />

        {/* DASHBOARD CORPORATIVO */}
        <Route path="dashboard-corporativo" element={<DashboardCorporativo />} />
        <Route path="dashboard-corporativo/resumo-financeiro" element={<ResumoFinanceiro />} />
        <Route path="dashboard-corporativo/mapa-expansao" element={<MapaExpansao />} />
        <Route path="dashboard-corporativo/alertas-sistema" element={<AlertasSistema />} />
        <Route path="dashboard-corporativo/indicadores-mobilidade" element={<IndicadoresMobilidade />} />
        <Route path="dashboard-corporativo/heatmap-resumido" element={<HeatmapResumido />} />

        {/* EXPANSÃO & VENDAS */}
        <Route path="expansao-vendas" element={<ExpansaoVendas />} />
        <Route path="expansao-vendas/franquias" element={<Franquias />} />
        <Route path="expansao-vendas/white-label" element={<WhiteLabel />} />
        <Route path="expansao-vendas/marketing-corporativo" element={<MarketingCorporativo />} />
        <Route path="expansao-vendas/prospeccao-corporativa" element={<ProspecaoCorporativa />} />

        {/* OPERAÇÕES & UNIDADES */}
        <Route path="operacoes-unidades" element={<OperacoesUnidades />} />

        {/* Subpáginas principais */}
        <Route path="operacoes-unidades/unidades-proprias" element={<UnidadesProprias />} />
        <Route path="operacoes-unidades/suporte-master" element={<SuporteMaster />} />
        <Route path="operacoes-unidades/monitoramento" element={<Monitoramento />} />
        <Route path="operacoes-unidades/configuracoes-unidade" element={<ConfiguracoesUnidade />} />

        {/* Unidades Próprias — internas */}
        <Route path="operacoes-unidades/unidades-proprias/painel" element={<PainelUnidade />} />
        <Route path="operacoes-unidades/unidades-proprias/relatorios" element={<RelatoriosUnidade />} />
        <Route path="operacoes-unidades/unidades-proprias/comparativos" element={<ComparativosUnidade />} />

        {/* Suporte Master — internas */}
        <Route path="operacoes-unidades/suporte-master/tickets" element={<Tickets />} />
        <Route path="operacoes-unidades/suporte-master/base-conhecimento" element={<BaseConhecimento />} />
        <Route path="operacoes-unidades/suporte-master/sla" element={<SLA />} />

        {/* Monitoramento — internas */}
        <Route path="operacoes-unidades/monitoramento/status-plataformas" element={<StatusPlataformas />} />
        <Route path="operacoes-unidades/monitoramento/logs" element={<Logs />} />
        <Route path="operacoes-unidades/monitoramento/alertas-tecnicos" element={<AlertasTecnicos />} />

        {/* FINANCEIRO & FISCAL */}
        <Route path="financeiro-fiscal" element={<FinanceiroFiscal />} />

        {/* Subpáginas principais */}
        <Route path="financeiro-fiscal/financeiro" element={<Financeiro />} />
        <Route path="financeiro-fiscal/repasses" element={<Repasses />} />
        <Route path="financeiro-fiscal/fiscal-contabil" element={<FiscalContabil />} />
        <Route path="financeiro-fiscal/cobranca" element={<Cobranca />} />

        {/* Financeiro — internas */}
        <Route path="financeiro-fiscal/financeiro/fluxo-caixa" element={<FluxoCaixa />} />
        <Route path="financeiro-fiscal/financeiro/contas-pagar-receber" element={<ContasPagarReceber />} />
        <Route path="financeiro-fiscal/financeiro/dre-balanco" element={<DreBalanco />} />
        <Route path="financeiro-fiscal/financeiro/projecoes" element={<Projecoes />} />
        <Route path="financeiro-fiscal/financeiro/faturamento-geral" element={<FaturamentoGeral />} />

        {/* Repasses — internas */}
        <Route path="financeiro-fiscal/repasses/repasse-motoristas" element={<RepasseMotoristas />} />
        <Route path="financeiro-fiscal/repasses/repasse-franquias" element={<RepasseFranquias />} />
        <Route path="financeiro-fiscal/repasses/repasse-white-label" element={<RepasseWhiteLabel />} />
        <Route path="financeiro-fiscal/repasses/ajustes-automaticos" element={<AjustesAutomaticos />} />

        {/* Fiscal & Contábil — internas */}
        <Route path="financeiro-fiscal/fiscal-contabil/nfe" element={<NFe />} />
        <Route path="financeiro-fiscal/fiscal-contabil/integracoes-contabeis" element={<IntegracoesContabeis />} />
        <Route path="financeiro-fiscal/fiscal-contabil/obrigacoes-acessorias" element={<ObrigacoesAcessorias />} />

      </Route>
    </Routes>
  );
};

export default Router;
