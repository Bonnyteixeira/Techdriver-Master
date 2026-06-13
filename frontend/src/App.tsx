import React from 'react';
import { Outlet } from 'react-router-dom';

import Sidebar from './layouts/Sidebar';
import Header from './layouts/Header';
import MainContent from './layouts/MainContent';
import LeadNotificationFAB from './components/LeadNotificationFAB';
import DriverNotificationFAB from './components/DriverNotificationFAB';

const App: React.FC = () => {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0a0a0a] text-neutral-200 selection:bg-blue-500/30 selection:text-blue-200">
      
      {/* Sidebar fixa à esquerda */}
      <Sidebar />

      {/* Área direita: Header + Conteúdo */}
      <div className="flex flex-col flex-1 h-full w-full relative">

        {/* Cabeçalho fixo */}
        <Header />

        {/* Área que renderiza cada subpágina */}
        <MainContent>
          {/* 🔵 CARREGA A PÁGINA DO MÓDULO OU DAS SUBPÁGINAS */}
          <Outlet /> 
        </MainContent>

      </div>

      {/* FABs flutuantes — notificações em tempo real */}
      <DriverNotificationFAB />
      <LeadNotificationFAB />

    </div>
  );
};

export default App;
