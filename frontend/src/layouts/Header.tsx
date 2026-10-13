import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getFormattedDateTime } from '../utils/dateUtils';
import { User, LogOut, ChevronDown, Sun, Moon, Palette } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';

const ROLE_LABEL: Record<string, string> = {
  MASTER_ADMIN: 'Administrador Master',
  SUPER_ADMIN: 'Super Administrador',
  FINANCIAL_ADMIN: 'Administrador Financeiro',
  SUPPORT_ADMIN: 'Administrador de Suporte',
  AUDITOR_ADMIN: 'Auditor',
  TENANT_ADMIN: 'Administrador da Franquia',
  MANAGER: 'Gerente',
  FRANCHISEE: 'Franqueado',
  DRIVER: 'Motorista',
  PASSENGER: 'Passageiro',
};

const Header: React.FC = () => {
  const [currentDateTime, setCurrentDateTime] = useState<string>(getFormattedDateTime);
  const [menuAberto, setMenuAberto] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDateTime(getFormattedDateTime());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!menuAberto) return;
    const aoClicarFora = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuAberto(false);
    };
    document.addEventListener('mousedown', aoClicarFora);
    return () => document.removeEventListener('mousedown', aoClicarFora);
  }, [menuAberto]);

  const sair = async () => {
    setMenuAberto(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header
      className="
        h-20 bg-neutral-200 dark:bg-neutral-950 flex items-center justify-between px-8
        relative z-40 shadow-sm transition-colors duration-300
        print:hidden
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

        <div ref={menuRef} className="relative">
          <button
            onClick={() => setMenuAberto((v) => !v)}
            className="flex items-center gap-2.5 cursor-pointer py-1.5 pl-1.5 pr-2.5 rounded-xl hover:bg-white/40 dark:hover:bg-white/5 transition-all duration-300 border border-transparent hover:border-neutral-300 dark:hover:border-neutral-700"
          >
            {/* Avatar */}
            <div className="relative shrink-0">
              <div className="h-8 w-8 rounded-full bg-white dark:bg-neutral-900 flex items-center justify-center text-[#0055FF] shadow-sm ring-2 ring-white dark:ring-neutral-800">
                <User size={16} strokeWidth={2.5} />
              </div>
              <span className="absolute bottom-0 right-0 h-2 w-2 bg-green-500 rounded-full border-2 border-neutral-200 dark:border-neutral-950" />
            </div>

            {/* User Info */}
            <div className="hidden md:flex flex-col items-start leading-tight">
              <span className="text-xs font-bold text-[#0055FF] tracking-wide max-w-[140px] truncate">
                {user?.name ?? "Usuário"}
              </span>
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium">
                {ROLE_LABEL[user?.role ?? ""] ?? user?.role ?? "—"}
              </span>
            </div>

            <ChevronDown size={14} className={`text-[#0055FF] shrink-0 transition-transform duration-300 ${menuAberto ? "rotate-180" : ""}`} />
          </button>

          {/* Dropdown */}
          {menuAberto && (
            <div className="absolute right-0 top-full mt-2 w-60 bg-white dark:bg-neutral-900 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.25)] border border-neutral-100 dark:border-neutral-800 z-50 overflow-hidden">

              {/* Dropdown Header */}
              <div className="px-4 py-3 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-3">
                <div className="h-9 w-9 shrink-0 rounded-full bg-[#0055FF]/10 flex items-center justify-center text-[#0055FF]">
                  <User size={18} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-neutral-800 dark:text-white truncate">{user?.name ?? "Usuário"}</h4>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">{user?.email ?? "—"}</p>
                </div>
              </div>

              {/* Minha Marca — identidade visual da própria operação, exclusiva de White Label; Matriz não tem tenant próprio */}
              {user?.tenantId && user?.tenantType === "WHITE_LABEL" && (
                <div className="p-1.5 border-b border-neutral-100 dark:border-neutral-800">
                  <button
                    onClick={() => { setMenuAberto(false); navigate('/minha-marca'); }}
                    className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 transition-all font-medium text-sm"
                  >
                    <Palette size={15} />
                    <span>Minha Marca</span>
                  </button>
                </div>
              )}

              {/* Encerrar Sessão */}
              <div className="p-1.5">
                <button
                  onClick={() => void sair()}
                  className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-400 transition-all font-medium text-sm"
                >
                  <LogOut size={15} />
                  <span>Encerrar Sessão</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
