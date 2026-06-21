import { useState } from "react";
import { Building2, Plus, Phone, Mail, MapPin } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

type StatusProsp = "INTERESSADO" | "EM_NEGOCIACAO" | "CONTRATADO" | "PERDIDO";

interface ProspectoCorporativo {
  id: string;
  empresa: string;
  setor: string;
  cidade: string;
  responsavel: string;
  email: string;
  telefone: string;
  colaboradores: number;
  valorEstimado: number;
  status: StatusProsp;
  origem: string;
  contatoEm: string;
}

const prospectos: ProspectoCorporativo[] = [
  { id: "pc1", empresa: "Grupo Solaris",         setor: "Energia",       cidade: "BH",   responsavel: "Carlos Mendes", email: "carlos@solaris.com",     telefone: "+55 31 3...", colaboradores: 150, valorEstimado: 12000, status: "EM_NEGOCIACAO", origem: "LinkedIn",     contatoEm: "2026-06-05" },
  { id: "pc2", empresa: "MegaTech Logística",    setor: "Logística",     cidade: "SP",   responsavel: "Ana Paula",     email: "ana@megatech.com",       telefone: "+55 11 3...", colaboradores: 320, valorEstimado: 28000, status: "INTERESSADO",   origem: "Google Ads",   contatoEm: "2026-06-10" },
  { id: "pc3", empresa: "SmartOffice Coworking", setor: "Coworking",     cidade: "SP",   responsavel: "Ricardo Lima",  email: "rlima@smartoffice.com",  telefone: "+55 11 3...", colaboradores: 85,  valorEstimado: 6500,  status: "CONTRATADO",    origem: "Indicação",    contatoEm: "2026-05-20" },
  { id: "pc4", empresa: "BioFarma Distribuidora",setor: "Farmacêutico",  cidade: "BH",   responsavel: "Fernanda Costa",email: "fcosta@biofarma.com",    telefone: "+55 31 3...", colaboradores: 210, valorEstimado: 19500, status: "INTERESSADO",   origem: "Prospecção",   contatoEm: "2026-06-12" },
  { id: "pc5", empresa: "Construtech Engenharia",setor: "Construção",    cidade: "Recife",responsavel: "Marcos Vieira", email: "marcos@constr.com",      telefone: "+55 81 3...", colaboradores: 95,  valorEstimado: 8000,  status: "PERDIDO",       origem: "Email Mkt",    contatoEm: "2026-04-15" },
];

const statusCfg: Record<StatusProsp, string> = {
  INTERESSADO:    "text-blue-400 bg-blue-900/20 border-blue-800/40",
  EM_NEGOCIACAO:  "text-amber-400 bg-amber-900/20 border-amber-800/40",
  CONTRATADO:     "text-green-400 bg-green-900/20 border-green-800/40",
  PERDIDO:        "text-neutral-500 bg-neutral-800 border-neutral-700",
};

const ProspecaoCorporativa: React.FC = () => {
  const [filtro, setFiltro] = useState<StatusProsp | "">("");
  const filtrados = filtro ? prospectos.filter(p => p.status === filtro) : prospectos;

  const totalPipeline  = prospectos.filter(p => p.status !== "PERDIDO").reduce((s, p) => s + p.valorEstimado, 0);
  const totalContratado = prospectos.filter(p => p.status === "CONTRATADO").reduce((s, p) => s + p.valorEstimado, 0);
  const totalColabs    = prospectos.reduce((s, p) => s + p.colaboradores, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Prospecção Corporativa</h2>
          <p className="text-neutral-400 text-sm mt-1">Empresas interessadas em contratos B2B — vouchers, frota dedicada e benefícios corporativos.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Nova Empresa
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Pipeline Ativo</p>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(totalPipeline)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Contratado</p>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(totalContratado)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Colaboradores</p>
          <p className="text-2xl font-bold">{totalColabs.toLocaleString("pt-BR")}</p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setFiltro("")} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === "" ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>Todos</button>
        {(["INTERESSADO", "EM_NEGOCIACAO", "CONTRATADO", "PERDIDO"] as StatusProsp[]).map(s => (
          <button key={s} onClick={() => setFiltro(s)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === s ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>{s}</button>
        ))}
      </div>

      <div className="space-y-3">
        {filtrados.map(p => (
          <div key={p.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex gap-3 flex-1 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-neutral-800 border border-neutral-700 flex items-center justify-center flex-shrink-0">
                  <Building2 size={16} className="text-neutral-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold">{p.empresa}</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusCfg[p.status]}`}>{p.status}</span>
                  </div>
                  <p className="text-xs text-neutral-500">{p.setor} · {p.colaboradores} colaboradores</p>
                  <div className="flex items-center gap-4 text-xs text-neutral-600 mt-1">
                    <span className="flex items-center gap-1"><MapPin size={9} />{p.cidade}</span>
                    <span className="flex items-center gap-1"><Mail size={9} />{p.email}</span>
                    <span className="flex items-center gap-1"><Phone size={9} />{p.telefone}</span>
                  </div>
                  <p className="text-xs text-neutral-600 mt-0.5">Origem: {p.origem} · Contato em: {new Date(p.contatoEm).toLocaleDateString("pt-BR")}</p>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-bold text-green-400">{fmtBRL(p.valorEstimado)}</p>
                <p className="text-xs text-neutral-600">estimado/mês</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ProspecaoCorporativa;
