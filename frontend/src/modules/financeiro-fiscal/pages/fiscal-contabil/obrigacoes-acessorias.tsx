import { CheckCircle, Clock, AlertCircle } from "lucide-react";

type StatusObrig = "ENTREGUE" | "PENDENTE" | "ATRASADA";

interface Obrigacao {
  id: string;
  nome: string;
  periodicidade: string;
  prazo: string;
  status: StatusObrig;
  orgao: string;
}

const obrigacoes: Obrigacao[] = [
  { id: "o1", nome: "SPED Fiscal",                periodicidade: "Mensal",    prazo: "2026-06-20", status: "PENDENTE",  orgao: "SEFAZ" },
  { id: "o2", nome: "SPED Contribuições",          periodicidade: "Mensal",    prazo: "2026-06-20", status: "PENDENTE",  orgao: "Receita Federal" },
  { id: "o3", nome: "EFD-Reinf",                   periodicidade: "Mensal",    prazo: "2026-06-15", status: "ENTREGUE",  orgao: "Receita Federal" },
  { id: "o4", nome: "DEFIS",                       periodicidade: "Anual",     prazo: "2026-03-31", status: "ENTREGUE",  orgao: "Simples Nacional" },
  { id: "o5", nome: "DAS Simples Nacional",         periodicidade: "Mensal",    prazo: "2026-06-20", status: "PENDENTE",  orgao: "Simples Nacional" },
  { id: "o6", nome: "GNRE (ICMS-ST)",              periodicidade: "Por operação",prazo:"2026-06-10", status: "ATRASADA",  orgao: "SEFAZ estadual" },
  { id: "o7", nome: "DCTF Web",                    periodicidade: "Mensal",    prazo: "2026-06-25", status: "PENDENTE",  orgao: "Receita Federal" },
  { id: "o8", nome: "ECF — Escrituração Contábil", periodicidade: "Anual",     prazo: "2026-07-31", status: "PENDENTE",  orgao: "Receita Federal" },
];

const statusCfg: Record<StatusObrig, { cls: string; Icon: React.ElementType; label: string }> = {
  ENTREGUE: { cls: "text-green-400 bg-green-900/20 border-green-800/40", Icon: CheckCircle, label: "Entregue" },
  PENDENTE: { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", Icon: Clock,        label: "Pendente" },
  ATRASADA: { cls: "text-red-400 bg-red-900/20 border-red-800/40",       Icon: AlertCircle,  label: "Atrasada" },
};

const ObrigacoesAcessorias: React.FC = () => {
  const entregues = obrigacoes.filter(o => o.status === "ENTREGUE").length;
  const pendentes = obrigacoes.filter(o => o.status === "PENDENTE").length;
  const atrasadas = obrigacoes.filter(o => o.status === "ATRASADA").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Obrigações Acessórias</h2>
        <p className="text-neutral-400 text-sm mt-1">Escrituração e envio de documentos fiscais obrigatórios.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Entregues</p></div>
          <p className="text-2xl font-bold text-green-400">{entregues}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Pendentes</p></div>
          <p className="text-2xl font-bold text-amber-400">{pendentes}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertCircle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Atrasadas</p></div>
          <p className="text-2xl font-bold text-red-400">{atrasadas}</p>
        </div>
      </div>

      {atrasadas > 0 && (
        <div className="bg-red-900/10 border border-red-800/30 rounded-xl p-4 text-xs text-red-300/80">
          <strong>Atenção:</strong> {atrasadas} obrigação(ões) com prazo vencido. Regularize imediatamente para evitar multas.
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Obrigação</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Órgão</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Periodicidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Prazo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {obrigacoes.map(o => {
              const cfg = statusCfg[o.status];
              const Icon = cfg.Icon;
              return (
                <tr key={o.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{o.nome}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{o.orgao}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{o.periodicidade}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{new Date(o.prazo).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={10} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {o.status !== "ENTREGUE" && (
                      <button className="px-2 py-1 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">Entregar</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ObrigacoesAcessorias;
