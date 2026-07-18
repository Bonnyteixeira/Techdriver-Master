import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import ListagemFranquias from "../modules/franquias/pages/Listagem";
import CadastroFranquia from "../modules/franquias/pages/Cadastro";
import DetalhesFranquia from "../modules/franquias/pages/Detalhes";

const FranquiasRoutes = () => (
  <Routes>
    <Route path="/franquias" element={<ListagemFranquias />} />
    <Route path="/franquias/novo" element={<CadastroFranquia />} />
    <Route path="/franquias/:id" element={<DetalhesFranquia />} />
    <Route path="*" element={<Navigate to="/franquias" replace />} />
  </Routes>
);

export default FranquiasRoutes;
