import { useState } from "react";
import { Search, User, Phone } from "lucide-react";

interface Passageiro {
  id: string;
  nome: string;
  telefone: string;
  cpf: string;
  corridas: number;
  avaliacao: number;
}

const passageiros: Passageiro[] = [
  { id: "p1", nome: "Ana Gomes",      telefone: "+55 31 98888-1234", cpf: "***.***.456-**", corridas: 34, avaliacao: 4.8 },
  { id: "p2", nome: "Carlos Lima",    telefone: "+55 11 97777-5678", cpf: "***.***.789-**", corridas: 12, avaliacao: 4.5 },
  { id: "p3", nome: "Lúcia Martins",  telefone: "+55 81 96666-9012", cpf: "***.***.012-**", corridas: 56, avaliacao: 4.9 },
  { id: "p4", nome: "Roberto Alves",  telefone: "+55 85 95555-3456", cpf: "***.***.345-**", corridas: 8,  avaliacao: 4.3 },
  { id: "p5", nome: "Fernanda Costa", telefone: "+55 21 94444-7890", cpf: "***.***.678-**", corridas: 21, avaliacao: 4.7 },
];

const BuscarPassageiro: React.FC = () => {
  const [busca, setBusca]   = useState("");
  const [selecionado, setSelecionado] = useState<Passageiro | null>(null);

  const filtrados = passageiros.filter(p =>
    p.nome.toLowerCase().includes(busca.toLowerCase()) ||
    p.telefone.includes(busca)
  );

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Buscar Passageiro</h2>
        <p className="text-neutral-400 text-sm mt-1">Etapa 1 de 6 — Localize o passageiro pelo nome ou telefone.</p>
      </div>

      {selecionado ? (
        <div className="bg-blue-900/20 border border-blue-800/40 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-blue-900/40 border border-blue-800/40 flex items-center justify-center">
              <User size={16} className="text-blue-400" />
            </div>
            <div>
              <p className="font-semibold">{selecionado.nome}</p>
              <p className="text-xs text-neutral-400">{selecionado.telefone} · CPF: {selecionado.cpf}</p>
            </div>
          </div>
          <div className="flex gap-4 text-xs text-neutral-400 mb-4">
            <span>{selecionado.corridas} corridas · Avaliação: {selecionado.avaliacao.toFixed(1)} ★</span>
          </div>
          <div className="flex gap-2">
            <button className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">Confirmar Passageiro</button>
            <button onClick={() => setSelecionado(null)} className="px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition-all">Trocar</button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Nome, CPF ou telefone..."
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="space-y-2">
            {filtrados.map(p => (
              <button key={p.id} onClick={() => setSelecionado(p)} className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center gap-3 hover:border-blue-800/60 hover:bg-neutral-800/50 transition-all text-left">
                <div className="w-8 h-8 rounded-full bg-neutral-700 flex items-center justify-center flex-shrink-0">
                  <User size={13} className="text-neutral-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">{p.nome}</p>
                  <div className="flex items-center gap-2 text-xs text-neutral-500 mt-0.5">
                    <Phone size={9} />{p.telefone}
                  </div>
                </div>
                <div className="text-right text-xs text-neutral-500">
                  <p>{p.corridas} corridas</p>
                  <p className="text-amber-400">{p.avaliacao.toFixed(1)} ★</p>
                </div>
              </button>
            ))}
            {filtrados.length === 0 && busca && (
              <div className="text-center py-8 text-neutral-500 text-sm">Nenhum passageiro encontrado.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default BuscarPassageiro;
