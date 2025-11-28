import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";

import App from "../App";

// Página principal do módulo Gestão da Empresa
import GestaoEmpresa from "../modules/gestao-empresa/pages/GestaoEmpresa";

// ==============================
// SUBPÁGINAS DO MÓDULO (11 novas)
// ==============================
import InfoEmpresa from "../modules/gestao-empresa/pages/info-empresa";
import Governanca from "../modules/gestao-empresa/pages/governanca";
import FuncionariosSetores from "../modules/gestao-empresa/pages/funcionarios-setores";
import AcessosPermissoes from "../modules/gestao-empresa/pages/acessos-permissoes";
import ConfiguracoesGlobais from "../modules/gestao-empresa/pages/configuracoes-globais";
import OperacaoNacional from "../modules/gestao-empresa/pages/operacao-nacional";
import IndicadoresCorporativos from "../modules/gestao-empresa/pages/indicadores-corporativos";
import FranquiasMatriz from "../modules/gestao-empresa/pages/franquias-matriz";
import WhiteLabelMatriz from "../modules/gestao-empresa/pages/white-label-matriz";
import DocumentacaoCompliance from "../modules/gestao-empresa/pages/documentacao-compliance";
import IntegracoesInfraestrutura from "../modules/gestao-empresa/pages/integracoes-infraestrutura";

const Router: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>

        {/* LAYOUT GLOBAL */}
        <Route path="/" element={<App />}>

          {/* 🔵 ROTA PRINCIPAL DO MÓDULO */}
          <Route path="gestao-empresa" element={<GestaoEmpresa />} />

          {/* ====================================== */}
          {/* 🔵 11 SUB-ROTAS OFICIAIS DO MÓDULO     */}
          {/* ====================================== */}
          <Route path="gestao-empresa/info-empresa" element={<InfoEmpresa />} />
          <Route path="gestao-empresa/governanca" element={<Governanca />} />
          <Route path="gestao-empresa/funcionarios-setores" element={<FuncionariosSetores />} />
          <Route path="gestao-empresa/acessos-permissoes" element={<AcessosPermissoes />} />
          <Route path="gestao-empresa/configuracoes-globais" element={<ConfiguracoesGlobais />} />
          <Route path="gestao-empresa/operacao-nacional" element={<OperacaoNacional />} />
          <Route path="gestao-empresa/indicadores-corporativos" element={<IndicadoresCorporativos />} />
          <Route path="gestao-empresa/franquias-matriz" element={<FranquiasMatriz />} />
          <Route path="gestao-empresa/white-label-matriz" element={<WhiteLabelMatriz />} />
          <Route path="gestao-empresa/documentacao-compliance" element={<DocumentacaoCompliance />} />
          <Route path="gestao-empresa/integracoes-infraestrutura" element={<IntegracoesInfraestrutura />} />

        </Route>

      </Routes>
    </BrowserRouter>
  );
};

export default Router;
