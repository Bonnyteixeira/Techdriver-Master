import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ClipboardList } from "lucide-react";
import ImplantacaoForm from "./ImplantacaoForm";

interface FranquiaImplantando {
  id: number;
  nome: string;
  cidade: string;
  estado: string;
  pct: number;
}

const mockFranquias: FranquiaImplantando[] = [
  { id: 1, nome: "TechDriver São Paulo Norte", cidade: "São Paulo", estado: "SP", pct: 80 },
  { id: 2, nome: "TechDriver Belo Horizonte", cidade: "Belo Horizonte", estado: "MG", pct: 45 },
  { id: 3, nome: "TechDriver Fortaleza", cidade: "Fortaleza", estado: "CE", pct: 20 },
  { id: 4, nome: "TechDriver Manaus", cidade: "Manaus", estado: "AM", pct: 60 },
];

const Implantacao: React.FC = () => {
  const navigate = useNavigate();
  const [selectedFranquia, setSelectedFranquia] = useState<FranquiaImplantando | undefined>();
  const [showForm, setShowForm] = useState(false);

  const openChecklist = (f: FranquiaImplantando) => {
    setSelectedFranquia(f);
    setShowForm(true);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-2">Implantação de Franquias</h1>
      <p className="text-neutral-400 text-sm mb-8">Acompanhe o processo de implantação de cada franquia.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {mockFranquias.map((f) => (
          <div key={f.id} className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-semibold text-lg">{f.nome}</h3>
                <p className="text-neutral-400 text-sm mt-0.5">{f.cidade} / {f.estado}</p>
              </div>
              <span className="text-2xl font-bold text-[#0055FF]">{f.pct}%</span>
            </div>

            <div className="mb-4">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-neutral-500">Progresso</span>
              </div>
              <div className="w-full bg-neutral-800 rounded-full h-2.5">
                <div
                  className={`h-2.5 rounded-full transition-all duration-500 ${
                    f.pct >= 80 ? "bg-green-500" : f.pct >= 50 ? "bg-[#0055FF]" : "bg-yellow-500"
                  }`}
                  style={{ width: `${f.pct}%` }}
                />
              </div>
            </div>

            <button
              onClick={() => openChecklist(f)}
              className="flex items-center gap-2 w-full justify-center px-4 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg text-sm font-semibold transition"
            >
              <ClipboardList size={15} />
              Ver Checklist
            </button>
          </div>
        ))}
      </div>

      <ImplantacaoForm
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        franquia={selectedFranquia ? { nome: selectedFranquia.nome, cidade: `${selectedFranquia.cidade} / ${selectedFranquia.estado}` } : undefined}
      />
    </div>
  );
};

export default Implantacao;
