import React, { useState, useEffect } from 'react';
import { getFormattedDateTime } from '../utils/dateUtils';
import { User, LogOut, ChevronDown, Settings, CreditCard, HelpCircle } from 'lucide-react';

const Header: React.FC = () => {
  const [currentDateTime, setCurrentDateTime] = useState<string>('');

  useEffect(() => {
    // Initial set
    setCurrentDateTime(getFormattedDateTime());

    // Update every second
    const timer = setInterval(() => {
      setCurrentDateTime(getFormattedDateTime());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  return (
    <header className="h-20 bg-neutral-200 flex items-center justify-between px-8 sticky top-0 z-50 shadow-sm transition-colors duration-300">
      
      {/* Left Side (Empty for balance) */}
      <div className="flex-1"></div>

      {/* Center - Date & Time (Absolute Center) */}
      <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2">
        <div className="text-[#0055FF] text-sm md:text-base font-semibold tracking-wide opacity-100 hover:opacity-90 transition-opacity cursor-default select-none">
          {currentDateTime || "Carregando..."}
        </div>
      </div>

      {/* Right Side - User Profile */}
      <div className="flex-1 flex justify-end items-center gap-6">
        
        <div className="group relative flex items-center gap-4 cursor-pointer p-2 rounded-xl hover:bg-white/40 transition-all duration-300 border border-transparent hover:border-neutral-300">
          {/* Avatar Area */}
          <div className="relative">
            <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center text-[#0055FF] shadow-sm ring-2 ring-white group-hover:ring-[#0055FF]/20 transition-all">
              <User size={20} strokeWidth={2.5} />
            </div>
            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 bg-green-500 rounded-full border-2 border-neutral-200"></span>
          </div>

          {/* User Info */}
          <div className="hidden md:flex flex-col items-start">
            <span className="text-sm font-bold text-[#0055FF] tracking-wide">
              Administrador
            </span>
            <span className="text-[10px] text-neutral-500 uppercase tracking-wider font-medium group-hover:text-neutral-700 transition-colors">
              TechDriver Master
            </span>
          </div>

          <ChevronDown size={16} className="text-[#0055FF] group-hover:rotate-180 transition-transform duration-300" />

          {/* Personalized Dropdown */}
          <div className="absolute right-0 top-full mt-4 w-72 bg-white rounded-2xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.1)] border border-neutral-100 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 transform origin-top-right z-50 overflow-hidden translate-y-2 group-hover:translate-y-0">
             
             {/* Dropdown Header */}
             <div className="p-5 bg-gradient-to-br from-neutral-50 to-white border-b border-neutral-100 flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-[#0055FF]/10 flex items-center justify-center text-[#0055FF]">
                  <User size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-neutral-800">Administrador</h4>
                  <p className="text-xs text-neutral-500">admin@techdriver.com</p>
                </div>
             </div>

             {/* Menu Items */}
             <div className="p-2">
                <div className="flex flex-col gap-1">
                  
                  <a href="#" className="flex items-center gap-3 px-4 py-3 rounded-lg text-neutral-600 hover:text-[#0055FF] hover:bg-[#0055FF]/5 transition-all group/item">
                    <User size={18} className="text-neutral-400 group-hover/item:text-[#0055FF]" />
                    <span className="text-sm font-medium">Meu Perfil</span>
                  </a>

                  <a href="#" className="flex items-center gap-3 px-4 py-3 rounded-lg text-neutral-600 hover:text-[#0055FF] hover:bg-[#0055FF]/5 transition-all group/item">
                    <Settings size={18} className="text-neutral-400 group-hover/item:text-[#0055FF]" />
                    <span className="text-sm font-medium">Configurações</span>
                  </a>

                  <a href="#" className="flex items-center gap-3 px-4 py-3 rounded-lg text-neutral-600 hover:text-[#0055FF] hover:bg-[#0055FF]/5 transition-all group/item">
                    <CreditCard size={18} className="text-neutral-400 group-hover/item:text-[#0055FF]" />
                    <span className="text-sm font-medium">Assinatura</span>
                    <span className="ml-auto text-[10px] font-bold bg-[#0055FF]/10 text-[#0055FF] px-2 py-0.5 rounded-full">PRO</span>
                  </a>
                  
                  <a href="#" className="flex items-center gap-3 px-4 py-3 rounded-lg text-neutral-600 hover:text-[#0055FF] hover:bg-[#0055FF]/5 transition-all group/item">
                    <HelpCircle size={18} className="text-neutral-400 group-hover/item:text-[#0055FF]" />
                    <span className="text-sm font-medium">Suporte</span>
                  </a>

                </div>
             </div>

             {/* Dropdown Footer */}
             <div className="p-2 border-t border-neutral-100 bg-neutral-50/50">
                <a href="#" className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-lg text-red-600 hover:bg-red-50 hover:text-red-700 transition-all font-medium text-sm">
                  <LogOut size={16} />
                  <span>Encerrar Sessão</span>
                </a>
             </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;