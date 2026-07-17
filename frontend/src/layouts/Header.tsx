import React, { useState, useEffect } from 'react';
import { getFormattedDateTime } from '../utils/dateUtils';
import { User, LogOut, ChevronDown, Sun, Moon } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

const Header: React.FC = () => {
  const [currentDateTime, setCurrentDateTime] = useState<string>('');
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    setCurrentDateTime(getFormattedDateTime());

    const timer = setInterval(() => {
      setCurrentDateTime(getFormattedDateTime());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  return (
    <header
      className="
        h-20 bg-neutral-200 dark:bg-neutral-950 flex items-center justify-between px-8
        relative z-40 shadow-sm transition-colors duration-300
      "
    >

      {/* Left Side (Empty for balance) */}
      <div className="flex-1"></div>

      {/* Center - Date & Time */}
      <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2">
        <div className="text-[#0055FF] text-sm md:text-base font-semibold tracking-wide cursor-default select-none">
          {currentDateTime || "Carregando..."}
        </div>
      </div>

      {/* Right Side - User Profile */}
      <div className="flex-1 flex justify-end items-center gap-4">

        {/* Alternar tema */}
        <button
          onClick={toggleTheme}
          title={theme === "light" ? "Ativar tema escuro" : "Ativar tema claro"}
          className="
            h-10 w-10 flex items-center justify-center rounded-xl
            text-[#0055FF] bg-white/40 hover:bg-white/70
            dark:bg-white/5 dark:hover:bg-white/10
            border border-transparent hover:border-neutral-300 dark:hover:border-neutral-700
            transition-all duration-300
          "
        >
          {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
        </button>

        <div className="group relative flex items-center gap-4 cursor-pointer p-2 rounded-xl hover:bg-white/40 dark:hover:bg-white/5 transition-all duration-300 border border-transparent hover:border-neutral-300 dark:hover:border-neutral-700">

          {/* Avatar */}
          <div className="relative">
            <div className="h-10 w-10 rounded-full bg-white dark:bg-neutral-900 flex items-center justify-center text-[#0055FF] shadow-sm ring-2 ring-white dark:ring-neutral-800 group-hover:ring-[#0055FF]/20 transition-all">
              <User size={20} strokeWidth={2.5} />
            </div>
            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 bg-green-500 rounded-full border-2 border-neutral-200 dark:border-neutral-950"></span>
          </div>

          {/* User Info */}
          <div className="hidden md:flex flex-col items-start">
            <span className="text-sm font-bold text-[#0055FF] tracking-wide">
              Administrador
            </span>
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium group-hover:text-neutral-700 dark:group-hover:text-neutral-200 transition-colors">
              TechDriver Master
            </span>
          </div>

          <ChevronDown size={16} className="text-[#0055FF] group-hover:rotate-180 transition-transform duration-300" />

          {/* Dropdown */}
          <div className="absolute right-0 top-full mt-4 w-72 bg-white dark:bg-neutral-900 rounded-2xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.1)] border border-neutral-100 dark:border-neutral-800 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 transform origin-top-right z-50 overflow-hidden translate-y-2 group-hover:translate-y-0">

             {/* Dropdown Header */}
             <div className="p-5 bg-gradient-to-br from-neutral-50 to-white dark:from-neutral-900 dark:to-neutral-900 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-[#0055FF]/10 flex items-center justify-center text-[#0055FF]">
                  <User size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-neutral-800 dark:text-white">Administrador</h4>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">admin@techdriver.com</p>
                </div>
             </div>

             {/* Dropdown Items */}
             <div className="p-2">
                <div className="flex flex-col gap-1">

                  {/* ✔ Meu Perfil */}
                  <a href="#" className="flex items-center gap-3 px-4 py-3 rounded-lg text-neutral-600 dark:text-neutral-300 hover:text-[#0055FF] hover:bg-[#0055FF]/5 transition-all">
                    <User size={18} className="text-neutral-400" />
                    <span className="text-sm font-medium">Meu Perfil</span>
                  </a>

                </div>
             </div>

             {/* Footer – ✔ Encerrar Sessão */}
             <div className="p-2 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/50">
                <a href="#" className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-400 transition-all font-medium text-sm">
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
