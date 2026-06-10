import { useState } from "react";
import { ArrowLeft, Store, CheckCircle, XCircle, PauseCircle, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";

type Categoria = "OFICINA" | "LAVA_RAPIDO" | "SEGURADORA" | "RASTREADOR" | "PECAS_AUTOMOTIVAS" | "BENEFICIOS_MOTORISTA";
type Status    = "ATIVO" | "PENDENTE" | "SUSPENSO" | "ENCERRADO";

interface Parceiro {
  id: string;
  nome: string;
  categoria: Categoria;
  status: Status;
  contato: string;
  cidade: string;
  cadastradoEm: string;
}

const parceiros: Parceiro[] = [
  { id: "MP-001", nome: "AutoCenter Silva",      categoria: "OFICINA",            status: "ATIVO",     contato: "(11) 9 8800-1234", cidade: "São Paulo",    cadastradoEm: "02/01/2026" },
  { id: "MP-002", nome: "Seguro Fácil Digital",  categoria: "SEGURADORA",         status: "ATIVO",     contato: "(21) 9 7700-5678", cidade: "Rio de Janeiro", cadastradoEm: "15/01/2026" },
  { id: "MP-003", nome: "Lava & Brilha Express", categoria: "LAVA_RAPIDO",        status: "PENDENTE",  contato: "(31) 9 6600-9012", cidade: "Belo Horizonte", cadastradoEm: "20/02/2026" },
  { id: "MP-004", nome: "RastroMax GPS",         categoria: "RASTREADOR",         status: "ATIVO",     contato: "(41) 9 5500-3456", cidade: "Curitiba",      cadastradoEm: "05/03/2026" },
  { id: "MP-005", nome: "PecasTop Auto",         categoria: "PECAS_AUTOMOTIVAS",  status: "SUSPENSO",  contato: "(51) 9 4400-7890", cidade: "Porto Alegre",  cadastradoEm: "10/03/2026" },
  { id: "MP-006", nome: "DriverBenefits Club",   categoria: "BENEFICIOS_MOTORISTA", status: "ATIVO",   contato: "(61) 9 3300-2345", cidade: "Brasília",      cadastradoEm: "18/04/2026" },
  { id: "MP-007", nome: "MecaTech Serviços",     categoria: "OFICINA",            status: "ENCERRADO", contato: "(71) 9 2200-6789", cidade: "Salvador",      cadastradoEm: "22/04/2026" },
];

const categoriaLabel: Record<Categoria, string> = {
  OFICINA:             "Oficina",
  LAVA_RAPIDO:         "Lava Rápido",
  SEGURADORA:          "Seguradora",
  RASTREADOR:          "Rastreador",
  PECAS_AUTOMOTIVAS:   "Peças Auto",
  BENEFICIOS_MOTORISTA:"Benefícios",
};

const statusConfig: Record<Status, { label: string; classes: string; icon: React.ReactNode }> = {
  ATIVO:     { label: "Ativo",     classes: "text-emerald-400 bg-emerald-900/30 border-emerald-800/50", icon: <CheckCircle size={10} /> },
  PENDENTE:  { label: "Pendente",  classes: "text-amber-400 bg-amber-900/30 border-amber-800/50",       icon: <PauseCircle size={10} /> },
  SUSPENSO:  { label: "Suspenso",  classes: "text-red-400 bg-red-900/30 border-red-800/50",             icon: <XCircle size={10} /> },
  ENCERRADO: { label: "Encerrado", classes: "text-neutral-400 bg-neutral-800 border-neutral-700",       icon: <XCircle size={10} /> },
};

const ListaParceiros = () => {
  const navigate = useNavigate();
  const [filtroStatus,    setFiltroStatus]    = useState<Status | "">("");
  const [filtroCategoria, setFiltroCategoria] = useState<Categoria | "">("");

  const ativos     = parceiros.filter((p) => p.status === "ATIVO").length;
  const pendentes  = parceiros.filter((p) => p.status === "PENDENTE").length;
  const suspensos  = parceiros.filter((p) => p.status === "SUSPENSO").length;

  const filtrados = parceiros
    .filter((p) => (!filtroStatus    || p.status    === filtroStatus))
    .filter((p) => (!filtroCategoria || p.categoria === filtroCategoria));

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Lista de Parceiros</h1>
        <p className="text-neutral-400 text-sm mt-1">Parceiros comerciais cadastrados no marketplace — doc/17 §Fase 7</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-emerald-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Ativos</p>
          <p className="text-3xl font-bold text-emerald-400">{ativos}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Pendentes</p>
          <p className="text-3xl font-bold text-amber-400">{pendentes}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Suspensos</p>
          <p className="text-3xl font-bold text-red-400">{suspensos}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-neutral-400">Status:</span>
          {(["", "ATIVO", "PENDENTE", "SUSPENSO", "ENCERRADO"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFiltroStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                filtroStatus === s
                  ? "bg-[#0055FF] text-white border-[#0047DD]"
                  : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
              }`}
            >
              {s || "Todos"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-neutral-400">Categoria:</span>
          <select
            value={filtroCategoria}
            onChange={(e) => setFiltroCategoria(e.target.value as Categoria | "")}
            className="px-3 py-1.5 rounded-lg text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 focus:outline-none focus:border-[#0055FF]"
          >
            <option value="">Todas</option>
            {Object.entries(categoriaLabel).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Parceiro</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Categoria</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Contato</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Cadastro</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((p) => {
              const sc = statusConfig[p.status];
              return (
                <tr key={p.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{p.id}</td>
                  <td className="px-4 py-3 text-white font-medium">{p.nome}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-xs bg-[#0055FF]/10 text-[#5599FF] border border-[#0055FF]/30">
                      {categoriaLabel[p.categoria]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${sc.classes}`}>
                      {sc.icon} {sc.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{p.cidade}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{p.contato}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{p.cadastradoEm}</td>
                  <td className="px-4 py-3">
                    <button className="flex items-center gap-1 px-3 py-1 text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all">
                      <Eye size={12} /> Ver
                    </button>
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

export default ListaParceiros;
