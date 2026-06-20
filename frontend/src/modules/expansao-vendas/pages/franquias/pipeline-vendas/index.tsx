import { useState } from "react";
import { TrendingUp, Plus, MapPin, Phone, Mail } from "lucide-react";
import { fmtBRL } from "../../../../../lib/utils";

type EtapaFunil = "PROSPECCAO" | "CONTATO" | "PROPOSTA" | "NEGOCIACAO" | "FECHADO" | "PERDIDO";

interface Lead {
  id: string;
  nome: string;
  cidade: string;
  contato: string;
  telefone: string;
  etapa: EtapaFunil;
  valorEstimado: number;
  dataContato: string;
  responsavel: string;
}

const leads: Lead[] = [
  { id: "l1", nome: "João Empreendedor",    cidade: "Uberlândia/MG",   contato: "joao@empresa.com",     telefone: "+55 34 9...", etapa: "PROSPECCAO", valorEstimado: 25000,  dataContato: "2026-06-10", responsavel: "Sales Team" },
  { id: "l2", nome: "Maria Investidora",    cidade: "Ribeirão Preto/SP",contato: "maria@inv.com",        telefone: "+55 16 9...", etapa: "CONTATO",    valorEstimado: 38000,  dataContato: "2026-06-08", responsavel: "Sales Team" },
  { id: "l3", nome: "Pedro Franchising",    cidade: "Cuiabá/MT",       contato: "pedro@franch.com",     telefone: "+55 65 9...", etapa: "PROPOSTA",   valorEstimado: 22000,  dataContato: "2026-06-05", responsavel: "Sales Team" },
  { id: "l4", nome: "Ana Negócios",         cidade: "Manaus/AM",       contato: "ana@neg.com",          telefone: "+55 92 9...", etapa: "NEGOCIACAO", valorEstimado: 45000,  dataContato: "2026-05-28", responsavel: "Diretor Comercial" },
  { id: "l5", nome: "Carlos Expansão",      cidade: "Belém/PA",        contato: "carlos@exp.com",       telefone: "+55 91 9...", etapa: "FECHADO",    valorEstimado: 31000,  dataContato: "2026-05-15", responsavel: "Sales Team" },
  { id: "l6", nome: "Lucia Empreendedora",  cidade: "Porto Alegre/RS", contato: "lucia@empr.com",       telefone: "+55 51 9...", etapa: "PERDIDO",    valorEstimado: 18000,  dataContato: "2026-04-20", responsavel: "Sales Team" },
];

const etapaCfg: Record<EtapaFunil, { cls: string; label: string; pos: number }> = {
  PROSPECCAO: { cls: "text-neutral-400 bg-neutral-800 border-neutral-700",       label: "Prospecção",   pos: 0 },
  CONTATO:    { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",           label: "Contato",      pos: 1 },
  PROPOSTA:   { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",        label: "Proposta",     pos: 2 },
  NEGOCIACAO: { cls: "text-orange-400 bg-orange-900/20 border-orange-800/40",     label: "Negociação",   pos: 3 },
  FECHADO:    { cls: "text-green-400 bg-green-900/20 border-green-800/40",        label: "Fechado",      pos: 4 },
  PERDIDO:    { cls: "text-red-400 bg-red-900/20 border-red-800/40",              label: "Perdido",      pos: 5 },
};

const etapas: EtapaFunil[] = ["PROSPECCAO", "CONTATO", "PROPOSTA", "NEGOCIACAO", "FECHADO", "PERDIDO"];

const PipelineVendas: React.FC = () => {
  const [etapaFiltro, setEtapaFiltro] = useState<EtapaFunil | "">("");

  const filtrados = etapaFiltro ? leads.filter(l => l.etapa === etapaFiltro) : leads;
  const valorPipeline = leads.filter(l => !["FECHADO", "PERDIDO"].includes(l.etapa)).reduce((s, l) => s + l.valorEstimado, 0);
  const valorFechado  = leads.filter(l => l.etapa === "FECHADO").reduce((s, l) => s + l.valorEstimado, 0);
  const taxaConversao = Math.round((leads.filter(l => l.etapa === "FECHADO").length / leads.filter(l => l.etapa !== "PROSPECCAO").length) * 100);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Pipeline de Vendas</h2>
          <p className="text-neutral-400 text-sm mt-1">Funil de prospecção e acompanhamento comercial da expansão.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Novo Lead
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Pipeline Ativo</p></div>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(valorPipeline)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Fechado (MRR)</p>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(valorFechado)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Taxa Conversão</p>
          <p className="text-2xl font-bold text-amber-400">{taxaConversao}%</p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setEtapaFiltro("")} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${etapaFiltro === "" ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
          Todos ({leads.length})
        </button>
        {etapas.map(e => {
          const count = leads.filter(l => l.etapa === e).length;
          const cfg = etapaCfg[e];
          return (
            <button key={e} onClick={() => setEtapaFiltro(e)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${etapaFiltro === e ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
              {cfg.label} ({count})
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        {filtrados.map(l => {
          const cfg = etapaCfg[l.etapa];
          return (
            <div key={l.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-semibold text-sm">{l.nome}</h3>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>{cfg.label}</span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-neutral-500">
                    <span className="flex items-center gap-1"><MapPin size={9} />{l.cidade}</span>
                    <span className="flex items-center gap-1"><Mail size={9} />{l.contato}</span>
                    <span className="flex items-center gap-1"><Phone size={9} />{l.telefone}</span>
                  </div>
                  <p className="text-xs text-neutral-600 mt-1">Responsável: {l.responsavel} · Contato: {new Date(l.dataContato).toLocaleDateString("pt-BR")}</p>
                </div>
                <div className="text-right ml-4">
                  <p className="text-sm font-bold text-green-400">{fmtBRL(l.valorEstimado)}</p>
                  <p className="text-xs text-neutral-600">valor estim./mês</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PipelineVendas;
