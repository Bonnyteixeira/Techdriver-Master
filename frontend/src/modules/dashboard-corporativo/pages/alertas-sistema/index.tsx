import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, AlertTriangle, Bell } from "lucide-react";

const AlertasSistema: React.FC = () => {
  const navigate = useNavigate();

  const alertas = [
    {
      tipo: "Royalties atrasados",
      descricao: "3 unidades com mais de 15 dias de atraso nos pagamentos.",
      nivel: "Crítico",
      cor: "text-red-400",
    },
    {
      tipo: "Tickets críticos",
      descricao: "12 chamados abertos com SLA acima de 48h.",
      nivel: "Alto",
      cor: "text-amber-400",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* BOTÃO VOLTAR */}
      <button
        onClick={() => navigate("/dashboard-corporativo")}
        className="
          inline-flex items-center gap-2 w-fit
          px-4 py-2 rounded-xl text-sm font-semibold
          bg-neutral-800 text-neutral-300 
          border border-neutral-700
          hover:bg-neutral-700 hover:text-white
          transition-all duration-200
        "
      >
        <ArrowLeft size={18} />
        Voltar para o Dashboard
      </button>

      {/* TÍTULO */}
      <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
        <Bell size={20} className="text-amber-400" />
        Alertas de Sistema
      </h2>

      <div className="grid gap-4 md:grid-cols-2">
        {alertas.map((item, index) => (
          <div
            key={index}
            className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-md flex flex-col gap-2"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className={item.cor} />
              <span className="text-sm font-semibold text-neutral-200">
                {item.tipo}
              </span>
            </div>
            <p className="text-sm text-neutral-400">{item.descricao}</p>
            <span
              className={`
                inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold 
                mt-2 w-fit
                ${
                  item.nivel === "Crítico"
                    ? "bg-red-500/10 text-red-400 border border-red-500/40"
                    : "bg-amber-500/10 text-amber-300 border border-amber-500/40"
                }
              `}
            >
              Nível: {item.nivel}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AlertasSistema;
