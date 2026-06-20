import { useState } from "react";
import { FileText, CheckCircle, Clock, XCircle, Download, Plus } from "lucide-react";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";

type NFeStatus = "AUTORIZADA" | "PENDENTE" | "CANCELADA" | "REJEITADA";

interface NFe {
  id: string;
  numero: string;
  serie: string;
  tomador: string;
  valor: number;
  emissao: string;
  status: NFeStatus;
  chave?: string;
}

const mockNFes: NFe[] = [
  { id: "n1", numero: "000001", serie: "001", tomador: "TechDriver BH Franquia",    valor: 2200,  emissao: "2026-06-01T10:00:00", status: "AUTORIZADA", chave: "35260612345678901234550010000000011234567890" },
  { id: "n2", numero: "000002", serie: "001", tomador: "MotoFácil App (WL)",         valor: 4200,  emissao: "2026-06-05T14:30:00", status: "AUTORIZADA", chave: "35260612345678901234550010000000021234567890" },
  { id: "n3", numero: "000003", serie: "001", tomador: "RideGo Startup",             valor: 1800,  emissao: "2026-06-08T09:15:00", status: "PENDENTE" },
  { id: "n4", numero: "000004", serie: "001", tomador: "TaxiNow Corp",               valor: 9800,  emissao: "2026-06-10T11:00:00", status: "REJEITADA" },
  { id: "n5", numero: "000005", serie: "001", tomador: "CabApp Brasil",              valor: 3500,  emissao: "2026-06-12T16:20:00", status: "AUTORIZADA", chave: "35260612345678901234550010000000051234567890" },
  { id: "n6", numero: "000006", serie: "001", tomador: "EntregaRápida ME",           valor: 980,   emissao: "2026-06-13T08:00:00", status: "PENDENTE" },
];

const statusCfg: Record<NFeStatus, { cls: string; Icon: React.ElementType; label: string }> = {
  AUTORIZADA: { cls: "text-green-400 bg-green-900/20 border-green-800/40", Icon: CheckCircle, label: "Autorizada" },
  PENDENTE:   { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", Icon: Clock,        label: "Pendente" },
  CANCELADA:  { cls: "text-neutral-400 bg-neutral-800 border-neutral-700", Icon: XCircle,      label: "Cancelada" },
  REJEITADA:  { cls: "text-red-400 bg-red-900/20 border-red-800/40",       Icon: XCircle,      label: "Rejeitada" },
};

const NFePage: React.FC = () => {
  const [filtro, setFiltro] = useState<NFeStatus | "">("");

  const totalAutorizadas = mockNFes.filter(n => n.status === "AUTORIZADA").reduce((s, n) => s + n.valor, 0);
  const pendentes        = mockNFes.filter(n => n.status === "PENDENTE").length;
  const rejeitadas       = mockNFes.filter(n => n.status === "REJEITADA").length;

  const filtradas = filtro ? mockNFes.filter(n => n.status === filtro) : mockNFes;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">NF-e</h2>
          <p className="text-neutral-400 text-sm mt-1">Emissão, consulta e gerenciamento de notas fiscais eletrônicas.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Emitir NF-e
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Autorizadas (valor)</p></div>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(totalAutorizadas)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Pendentes</p></div>
          <p className="text-2xl font-bold text-amber-400">{pendentes}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><XCircle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Rejeitadas</p></div>
          <p className="text-2xl font-bold text-red-400">{rejeitadas}</p>
        </div>
      </div>

      <div className="flex gap-2">
        {(["", "AUTORIZADA", "PENDENTE", "REJEITADA", "CANCELADA"] as const).map(s => (
          <button key={s} onClick={() => setFiltro(s)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === s ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {s || "Todas"}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Nº / Série</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tomador</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Emissão</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map(n => {
              const cfg = statusCfg[n.status];
              const Icon = cfg.Icon;
              return (
                <tr key={n.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-300">{n.numero}/{n.serie}</td>
                  <td className="px-4 py-3 font-medium">{n.tomador}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{fmtDateTime(n.emissao)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{fmtBRL(n.valor)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={10} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {n.status === "AUTORIZADA" && (
                        <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">
                          <Download size={10} /> XML
                        </button>
                      )}
                      <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">
                        <FileText size={10} /> DANFE
                      </button>
                    </div>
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

export default NFePage;
