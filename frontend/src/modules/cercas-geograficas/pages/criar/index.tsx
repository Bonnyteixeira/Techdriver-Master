import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle, Hexagon } from "lucide-react";
import CercaForm, { CercaFormValues } from "../CercaForm";
import { cercasGeograficasService } from "../../../../services/cercas-geograficas.service";
import { useAuth } from "../../../../contexts/AuthContext";

const NovaCerca: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (values: CercaFormValues) => {
    await cercasGeograficasService.create({ ...values, tenantId });
    setSaved(true);
    setTimeout(() => navigate("/cercas-geograficas/listagem"), 1400);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Cerca geográfica criada com sucesso!</h2>
        <p className="text-sm text-neutral-400">A nova área operacional já está disponível na plataforma.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 text-white">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-neutral-300 transition-all hover:bg-neutral-700"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: "#3C82FF1A", color: "#3C82FF", boxShadow: "0 0 16px #3C82FF33" }}>
          <Hexagon size={20} />
        </span>
        <div>
          <h1 className="text-2xl font-bold">Nova Cerca</h1>
          <p className="mt-1 text-sm text-neutral-400">Defina a área operacional, regras e identidade visual da cerca geográfica.</p>
        </div>
      </div>

      <CercaForm onSubmit={handleSubmit} onCancel={() => navigate("/cercas-geograficas/listagem")} submitLabel="Salvar Cerca" />
    </div>
  );
};

export default NovaCerca;
