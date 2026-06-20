import { TrendingUp, Phone, Clock, Star } from "lucide-react";

interface MetricasOperador {
  id: string;
  nome: string;
  chamados: number;
  tempoMedio: string;
  satisfacao: number;
  resolucaoPrimeiro: number;
  online: boolean;
}

const metricas: MetricasOperador[] = [
  { id: "o1", nome: "Ana Lima",        chamados: 31, tempoMedio: "3m 42s", satisfacao: 4.8, resolucaoPrimeiro: 87, online: true },
  { id: "o2", nome: "Maria Santos",    chamados: 23, tempoMedio: "4m 10s", satisfacao: 4.7, resolucaoPrimeiro: 82, online: true },
  { id: "o3", nome: "João Silva",      chamados: 18, tempoMedio: "5m 01s", satisfacao: 4.5, resolucaoPrimeiro: 78, online: true },
  { id: "o4", nome: "Fabiana Costa",   chamados: 7,  tempoMedio: "6m 33s", satisfacao: 4.6, resolucaoPrimeiro: 71, online: true },
  { id: "o5", nome: "Carlos Mendes",   chamados: 0,  tempoMedio: "—",     satisfacao: 4.4, resolucaoPrimeiro: 75, online: false },
];

const maxChamados = Math.max(...metricas.map(m => m.chamados));

const ProdutividadeOperador: React.FC = () => {
  const totalChamados = metricas.reduce((s, m) => s + m.chamados, 0);
  const mediaSatisf   = (metricas.filter(m => m.chamados > 0).reduce((s, m) => s + m.satisfacao, 0) / metricas.filter(m => m.chamados > 0).length).toFixed(1);
  const mediaResol    = Math.round(metricas.filter(m => m.chamados > 0).reduce((s, m) => s + m.resolucaoPrimeiro, 0) / metricas.filter(m => m.chamados > 0).length);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Produtividade dos Operadores</h2>
        <p className="text-neutral-400 text-sm mt-1">KPIs de atendimento e desempenho individual — hoje.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Phone size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Total Chamados</p></div>
          <p className="text-2xl font-bold text-blue-400">{totalChamados}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Star size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Satisfação Média</p></div>
          <p className="text-2xl font-bold text-green-400">{mediaSatisf} ★</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Resolução 1º Contato</p></div>
          <p className="text-2xl font-bold text-amber-400">{mediaResol}%</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-neutral-400" /><p className="text-xs text-neutral-400">Online Agora</p></div>
          <p className="text-2xl font-bold">{metricas.filter(m => m.online).length}</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Ranking de Chamados — Hoje</h3>
        <div className="space-y-3">
          {metricas.sort((a, b) => b.chamados - a.chamados).map((m, i) => {
            const pct = maxChamados > 0 ? (m.chamados / maxChamados) * 100 : 0;
            return (
              <div key={m.id} className="flex items-center gap-3">
                <span className="text-xs text-neutral-600 w-4 text-right">{i + 1}</span>
                <div className="flex-1">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="flex items-center gap-1.5">
                      {m.online && <span className="w-1.5 h-1.5 bg-green-400 rounded-full" />}
                      <span className="text-neutral-300">{m.nome}</span>
                    </span>
                    <span className="text-neutral-400">{m.chamados} chamados</span>
                  </div>
                  <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Operador</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Chamados</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tempo Médio</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Satisfação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Resol. 1º Contato</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
            </tr>
          </thead>
          <tbody>
            {metricas.map(m => (
              <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-medium">{m.nome}</td>
                <td className="px-4 py-3 text-right font-bold">{m.chamados}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{m.tempoMedio}</td>
                <td className="px-4 py-3 text-right text-amber-400 font-semibold">{m.satisfacao.toFixed(1)} ★</td>
                <td className="px-4 py-3 text-right">
                  <span className={`font-semibold ${m.resolucaoPrimeiro >= 80 ? "text-green-400" : m.resolucaoPrimeiro >= 70 ? "text-amber-400" : "text-red-400"}`}>{m.resolucaoPrimeiro}%</span>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 text-xs ${m.online ? "text-green-400" : "text-neutral-500"}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${m.online ? "bg-green-400 animate-pulse" : "bg-neutral-600"}`} />{m.online ? "Online" : "Offline"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ProdutividadeOperador;
