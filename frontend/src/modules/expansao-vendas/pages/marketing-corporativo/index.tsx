import { useState } from "react";
import { Megaphone, TrendingUp, Users, DollarSign, ExternalLink } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

type StatusCampanha = "ATIVA" | "PLANEJADA" | "ENCERRADA" | "PAUSADA";

interface Campanha {
  id: string;
  nome: string;
  canal: string;
  investimento: number;
  leads: number;
  conversoes: number;
  cpl: number;
  inicio: string;
  fim: string;
  status: StatusCampanha;
}

const campanhas: Campanha[] = [
  { id: "c1", nome: "Google Ads — Franchising",    canal: "Google",     investimento: 8500,  leads: 142, conversoes: 12, cpl: 59.86, inicio: "2026-06-01", fim: "2026-06-30", status: "ATIVA" },
  { id: "c2", nome: "LinkedIn B2B Corporativo",    canal: "LinkedIn",   investimento: 4200,  leads: 68,  conversoes: 5,  cpl: 61.76, inicio: "2026-06-01", fim: "2026-06-30", status: "ATIVA" },
  { id: "c3", nome: "WhatsApp Prospecção",         canal: "WhatsApp",   investimento: 1200,  leads: 89,  conversoes: 8,  cpl: 13.48, inicio: "2026-05-15", fim: "2026-06-15", status: "ENCERRADA" },
  { id: "c4", nome: "Instagram Motoristas",        canal: "Instagram",  investimento: 3000,  leads: 215, conversoes: 31, cpl: 13.95, inicio: "2026-07-01", fim: "2026-07-31", status: "PLANEJADA" },
  { id: "c5", nome: "Email Marketing Franqueados", canal: "Email",      investimento: 500,   leads: 44,  conversoes: 3,  cpl: 11.36, inicio: "2026-06-10", fim: "2026-06-20", status: "ENCERRADA" },
];

const statusCfg: Record<StatusCampanha, string> = {
  ATIVA:     "text-green-400 bg-green-900/20 border-green-800/40",
  PLANEJADA: "text-blue-400 bg-blue-900/20 border-blue-800/40",
  ENCERRADA: "text-neutral-500 bg-neutral-800 border-neutral-700",
  PAUSADA:   "text-amber-400 bg-amber-900/20 border-amber-800/40",
};

const MarketingCorporativo: React.FC = () => {
  const [filtro, setFiltro] = useState<StatusCampanha | "">("");
  const filtradas = filtro ? campanhas.filter(c => c.status === filtro) : campanhas;

  const totalInvestimento = campanhas.reduce((s, c) => s + c.investimento, 0);
  const totalLeads        = campanhas.reduce((s, c) => s + c.leads, 0);
  const totalConversoes   = campanhas.reduce((s, c) => s + c.conversoes, 0);
  const taxaConversao     = Math.round((totalConversoes / totalLeads) * 100);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Marketing Corporativo</h2>
          <p className="text-neutral-400 text-sm mt-1">Gestão de campanhas de aquisição de franqueados, motoristas e clientes B2B.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Megaphone size={14} /> Nova Campanha
        </button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><DollarSign size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Investimento</p></div>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(totalInvestimento)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Users size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Leads Gerados</p></div>
          <p className="text-2xl font-bold text-green-400">{totalLeads}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Conversões</p></div>
          <p className="text-2xl font-bold text-amber-400">{totalConversoes}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Taxa Conversão</p>
          <p className="text-2xl font-bold">{taxaConversao}%</p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setFiltro("")} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === "" ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>Todas</button>
        {(["ATIVA", "PLANEJADA", "ENCERRADA", "PAUSADA"] as StatusCampanha[]).map(s => (
          <button key={s} onClick={() => setFiltro(s)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === s ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>{s}</button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Campanha</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Canal</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Investimento</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Leads</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Conversões</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">CPL</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map(c => (
              <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium">{c.nome}</p>
                  <p className="text-xs text-neutral-600">{c.inicio} – {c.fim}</p>
                </td>
                <td className="px-4 py-3 text-xs text-neutral-400">{c.canal}</td>
                <td className="px-4 py-3 text-right text-neutral-300">{fmtBRL(c.investimento)}</td>
                <td className="px-4 py-3 text-right font-bold">{c.leads}</td>
                <td className="px-4 py-3 text-right text-green-400 font-bold">{c.conversoes}</td>
                <td className="px-4 py-3 text-right text-neutral-400">{fmtBRL(c.cpl)}</td>
                <td className="px-4 py-3"><span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusCfg[c.status]}`}>{c.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MarketingCorporativo;
