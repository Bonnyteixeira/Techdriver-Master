import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2 } from "lucide-react";

const SidebarButtonGestaoEmpresa: React.FC = () => {
  const navigate = useNavigate();
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <button
      onClick={() => navigate("/gestao-empresa")}
      className={`
        group flex items-center gap-3 w-full px-4 py-3 rounded-xl
        bg-[#0D0D0D]
        text-[#E5F9FF]                            /* texto claro azulado */
        border border-[#1F2937]
        shadow-sm

        hover:bg-[#00E5FF]/10                     /* fundo leve turquesa no hover */
        hover:border-[#00E5FF]/60                 /* borda glow */
        hover:text-[#00E5FF]                      /* texto turquesa */
        hover:shadow-[0_0_12px_#00E5FF55]         /* glow elegante */
        transition-all duration-200
      `}
    >
      <Building2
        className="
          w-5 h-5 text-[#F3F4F6]
          group-hover:text-[#00E5FF]
          transition-all duration-200
        "
      />

      {/* Some quando o menu está colapsado */}
      {!isCollapsed && (
        <span className="text-sm font-semibold tracking-wide">
          Gestão da Empresa
        </span>
      )}
    </button>
  );
};

export default SidebarButtonGestaoEmpresa;
