import React, { useState } from "react";
import { CheckCircle, XCircle } from "lucide-react";

type StatusCidade = "ATIVA" | "SUSPENSA" | "INATIVA";

const cidadesMock: {
  id: string;
  nome: string;
  uf: string;
  tipo: string;
  tenant: string;
  status: StatusCidade;
}[] = [
  { id: "C-001", nome: "Catanduva", uf: "SP", tipo: "FRANQUIA", tenant: "T-001", status: "ATIVA" },
  { id: "C-002", nome: "Araraquara", uf: "SP", tipo: "FRANQUIA", tenant: "T-002", status: "ATIVA" },
  { id: "C-003", nome: "Ribeirão Preto", uf: "SP", tipo: "PRÓPRIA", tenant: "T-003", status: "ATIVA" },
  { id: "C-004", nome: "São José do Rio Preto", uf: "SP", tipo: "PRÓPRIA", tenant: "T-004", status: "ATIVA" },
  { id: "C-005", nome: "Campinas", uf: "SP", tipo: "WHITE_LABEL", tenant: "T-005", status: "SUSPENSA" },
  { id: "C-006", nome: "Bauru", uf: "SP", tipo: "FRANQUIA", tenant: "T-006", status: "INATIVA" },
];

const AtivarDesativarCidade: React.FC = () => {
  const [cidades, setCidades] = useState(cidadesMock);
  const [motivo, setMotivo] = useState<{ [id: string]: string }>({});
  const [confirmando, setConfirmando] = useState<string | null>(null);

  const toggleStatus = (id: string) => {
    setCidades((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, status: c.status === "ATIVA" ? "SUSPENSA" : "ATIVA" }
          : c
      )
    );
    setConfirmando(null);
    setMotivo((p) => ({ ...p, [id]: "" }));
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl font-bold text-white">Ativar / Desativar Cidade</h2>
        <p className="text-neutral-400 text-sm mt-1">
          A suspensão de uma cidade remove sua disponibilidade do aplicativo sem excluir dados.
          Toda suspensão deve ser registrada com motivo (RN-PM-006).
        </p>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
              <th className="px-5 py-3 text-left">Cidade</th>
              <th className="px-5 py-3 text-left">UF</th>
              <th className="px-5 py-3 text-left">Tipo</th>
              <th className="px-5 py-3 text-left">Status</th>
              <th className="px-5 py-3 text-left">Motivo</th>
              <th className="px-5 py-3 text-left">Ação</th>
            </tr>
          </thead>
          <tbody>
            {cidades.map((c) => (
              <tr
                key={c.id}
                className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors"
              >
                <td className="px-5 py-3 text-white font-medium">{c.nome}</td>
                <td className="px-5 py-3 text-neutral-300">{c.uf}</td>
                <td className="px-5 py-3 text-xs text-neutral-400">{c.tipo}</td>
                <td className="px-5 py-3">
                  <span
                    className={`flex items-center gap-1 w-fit px-2 py-0.5 rounded text-xs font-semibold ${
                      c.status === "ATIVA"
                        ? "bg-emerald-900/50 text-emerald-400"
                        : c.status === "SUSPENSA"
                        ? "bg-amber-900/50 text-amber-400"
                        : "bg-neutral-700 text-neutral-400"
                    }`}
                  >
                    {c.status === "ATIVA" ? (
                      <CheckCircle size={11} />
                    ) : (
                      <XCircle size={11} />
                    )}
                    {c.status}
                  </span>
                </td>
                <td className="px-5 py-3">
                  {c.status !== "ATIVA" || confirmando === c.id ? (
                    <input
                      value={motivo[c.id] || ""}
                      onChange={(e) =>
                        setMotivo((p) => ({ ...p, [c.id]: e.target.value }))
                      }
                      placeholder="Informe o motivo..."
                      className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors w-48"
                    />
                  ) : (
                    <span className="text-neutral-600 text-xs">—</span>
                  )}
                </td>
                <td className="px-5 py-3">
                  {c.status === "INATIVA" ? (
                    <span className="text-xs text-neutral-600">Encerrada</span>
                  ) : confirmando === c.id ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => toggleStatus(c.id)}
                        disabled={!motivo[c.id]?.trim()}
                        className="text-xs px-3 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        Confirmar
                      </button>
                      <button
                        onClick={() => setConfirmando(null)}
                        className="text-xs px-3 py-1 rounded bg-neutral-700 text-neutral-300 hover:bg-neutral-600 transition-colors"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmando(c.id)}
                      className={`text-xs px-3 py-1.5 rounded font-semibold transition-colors ${
                        c.status === "ATIVA"
                          ? "bg-amber-900/40 text-amber-400 hover:bg-amber-900/70 border border-amber-800"
                          : "bg-emerald-900/40 text-emerald-400 hover:bg-emerald-900/70 border border-emerald-800"
                      }`}
                    >
                      {c.status === "ATIVA" ? "Suspender" : "Reativar"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AtivarDesativarCidade;
