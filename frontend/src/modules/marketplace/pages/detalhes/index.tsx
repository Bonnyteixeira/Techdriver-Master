import { useState } from "react";
import { ArrowLeft, CheckCircle, PauseCircle, XCircle, Store } from "lucide-react";
import { useNavigate } from "react-router-dom";

type Status = "ATIVO" | "SUSPENSO" | "ENCERRADO";

const DetalhesParceiro = () => {
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("ATIVO");
  const [acao,   setAcao]   = useState<string | null>(null);

  const statusColors: Record<Status, string> = {
    ATIVO:     "text-emerald-400 bg-emerald-900/30 border-emerald-800/50",
    SUSPENSO:  "text-red-400 bg-red-900/30 border-red-800/50",
    ENCERRADO: "text-neutral-400 bg-neutral-800 border-neutral-700",
  };

  const handleAction = (novoStatus: Status, label: string) => {
    setStatus(novoStatus);
    setAcao(label);
    setTimeout(() => setAcao(null), 3000);
  };

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Detalhes do Parceiro</h1>
        <p className="text-neutral-400 text-sm mt-1">Consulta e gestão individual — doc/17 §Fase 7</p>
      </div>

      {/* Seletor de exemplo */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-neutral-400">Parceiro:</span>
        <select className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]">
          <option>MP-001 — AutoCenter Silva</option>
          <option>MP-002 — Seguro Fácil Digital</option>
          <option>MP-004 — RastroMax GPS</option>
        </select>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 max-w-2xl space-y-5">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-[#0055FF]/10 border border-[#0055FF]/30 flex items-center justify-center">
            <Store size={22} className="text-[#5599FF]" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">AutoCenter Silva</h2>
            <p className="text-neutral-400 text-sm">Oficina · São Paulo · CNPJ: 12.345.678/0001-99</p>
          </div>
          <span className={`ml-auto inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border ${statusColors[status]}`}>
            {status}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-neutral-400 text-xs mb-1">Contato</p>
            <p className="text-white">(11) 9 8800-1234</p>
          </div>
          <div>
            <p className="text-neutral-400 text-xs mb-1">E-mail</p>
            <p className="text-white">contato@autocentersilva.com.br</p>
          </div>
          <div>
            <p className="text-neutral-400 text-xs mb-1">Cadastrado em</p>
            <p className="text-white">02/01/2026</p>
          </div>
          <div>
            <p className="text-neutral-400 text-xs mb-1">Última atualização</p>
            <p className="text-white">10/06/2026</p>
          </div>
        </div>

        <div>
          <p className="text-neutral-400 text-xs mb-1">Descrição</p>
          <p className="text-neutral-300 text-sm">Oficina mecânica parceira com desconto exclusivo de 15% para motoristas TechDriver. Atendimento 24h.</p>
        </div>

        {/* Ações */}
        <div className="border-t border-neutral-800 pt-4 flex flex-wrap gap-3">
          {status !== "ATIVO" && (
            <button
              onClick={() => handleAction("ATIVO", "Parceiro ativado")}
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-emerald-900/40 text-emerald-400 border border-emerald-800/50 rounded-xl hover:bg-emerald-900/70 transition-all"
            >
              <CheckCircle size={15} /> Ativar
            </button>
          )}
          {status === "ATIVO" && (
            <button
              onClick={() => handleAction("SUSPENSO", "Parceiro suspenso")}
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-amber-900/40 text-amber-400 border border-amber-800/50 rounded-xl hover:bg-amber-900/70 transition-all"
            >
              <PauseCircle size={15} /> Suspender
            </button>
          )}
          {status !== "ENCERRADO" && (
            <button
              onClick={() => handleAction("ENCERRADO", "Parceiro encerrado")}
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-red-900/40 text-red-400 border border-red-800/50 rounded-xl hover:bg-red-900/70 transition-all"
            >
              <XCircle size={15} /> Encerrar
            </button>
          )}
          {acao && (
            <span className="flex items-center text-emerald-400 text-sm font-medium">{acao} com sucesso.</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default DetalhesParceiro;
