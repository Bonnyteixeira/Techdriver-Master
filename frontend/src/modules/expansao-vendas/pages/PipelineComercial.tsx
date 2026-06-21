import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight } from "lucide-react";

interface PipelineCard {
  id: number;
  nome: string;
  cidade: string;
  estado: string;
  valor: string;
  data: string;
  coluna: string;
}

const colunas = [
  "Lead",
  "Contato Realizado",
  "Qualificado",
  "Apresentação",
  "Proposta",
  "Negociação",
  "Contrato",
  "Implantação",
  "Concluído",
];

const mockCards: PipelineCard[] = [
  { id: 1, nome: "Carlos Eduardo Silva", cidade: "São Paulo", estado: "SP", valor: "R$ 180.000", data: "12/06/2026", coluna: "Lead" },
  { id: 2, nome: "Mariana Costa", cidade: "Belo Horizonte", estado: "MG", valor: "R$ 150.000", data: "11/06/2026", coluna: "Lead" },
  { id: 3, nome: "Roberto Almeida", cidade: "Curitiba", estado: "PR", valor: "R$ 200.000", data: "10/06/2026", coluna: "Contato Realizado" },
  { id: 4, nome: "Fernanda Lima", cidade: "Porto Alegre", estado: "RS", valor: "R$ 170.000", data: "09/06/2026", coluna: "Qualificado" },
  { id: 5, nome: "Diego Nascimento", cidade: "Fortaleza", estado: "CE", valor: "R$ 160.000", data: "08/06/2026", coluna: "Qualificado" },
  { id: 6, nome: "Ana Paula Ferreira", cidade: "Salvador", estado: "BA", valor: "R$ 190.000", data: "07/06/2026", coluna: "Apresentação" },
  { id: 7, nome: "Lucas Mendes", cidade: "Manaus", estado: "AM", valor: "R$ 155.000", data: "06/06/2026", coluna: "Proposta" },
  { id: 8, nome: "Patricia Souza", cidade: "Recife", estado: "PE", valor: "R$ 175.000", data: "05/06/2026", coluna: "Negociação" },
  { id: 9, nome: "Rafael Gomes", cidade: "Florianópolis", estado: "SC", valor: "R$ 165.000", data: "04/06/2026", coluna: "Contrato" },
  { id: 10, nome: "Juliana Torres", cidade: "Goiânia", estado: "GO", valor: "R$ 185.000", data: "03/06/2026", coluna: "Implantação" },
  { id: 11, nome: "Marcos Oliveira", cidade: "Campinas", estado: "SP", valor: "R$ 195.000", data: "02/06/2026", coluna: "Concluído" },
];

const colunaCores: Record<string, string> = {
  "Lead": "border-blue-500/40",
  "Contato Realizado": "border-cyan-500/40",
  "Qualificado": "border-teal-500/40",
  "Apresentação": "border-yellow-500/40",
  "Proposta": "border-orange-500/40",
  "Negociação": "border-red-500/40",
  "Contrato": "border-purple-500/40",
  "Implantação": "border-pink-500/40",
  "Concluído": "border-green-500/40",
};

const PipelineComercial: React.FC = () => {
  const navigate = useNavigate();
  const [cards, setCards] = useState<PipelineCard[]>(mockCards);

  const moverParaProxima = (card: PipelineCard) => {
    const idx = colunas.indexOf(card.coluna);
    if (idx < colunas.length - 1) {
      setCards((prev) =>
        prev.map((c) => c.id === card.id ? { ...c, coluna: colunas[idx + 1] } : c)
      );
    }
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-2">Pipeline Comercial</h1>
      <p className="text-neutral-400 text-sm mb-6">Gerencie os leads em cada etapa do funil de vendas.</p>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {colunas.map((coluna) => {
          const cardsColuna = cards.filter((c) => c.coluna === coluna);
          return (
            <div key={coluna} className={`min-w-[280px] bg-neutral-900 border ${colunaCores[coluna]} rounded-xl flex flex-col`}>
              <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800">
                <span className="font-semibold text-sm">{coluna}</span>
                <span className="bg-neutral-700 text-neutral-300 text-xs font-bold px-2 py-0.5 rounded-full">
                  {cardsColuna.length}
                </span>
              </div>
              <div className="flex flex-col gap-3 p-3 flex-1">
                {cardsColuna.length === 0 ? (
                  <div className="text-center py-6 text-neutral-600 text-xs">Sem leads</div>
                ) : (
                  cardsColuna.map((card) => (
                    <div key={card.id} className="bg-neutral-800 border border-neutral-700 rounded-lg p-3">
                      <p className="font-semibold text-sm mb-1">{card.nome}</p>
                      <p className="text-xs text-neutral-400">{card.cidade} / {card.estado}</p>
                      <p className="text-xs text-green-400 font-medium mt-1">{card.valor}</p>
                      <p className="text-xs text-neutral-500 mt-0.5">{card.data}</p>
                      {coluna !== "Concluído" && (
                        <button
                          onClick={() => moverParaProxima(card)}
                          className="flex items-center gap-1 mt-2 text-xs text-[#0055FF] hover:text-[#3C82FF] transition font-medium"
                        >
                          Mover para próxima <ChevronRight size={12} />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-neutral-600 text-xs mt-4 text-center">
        Drag and drop será implementado na integração com backend.
      </p>
    </div>
  );
};

export default PipelineComercial;
