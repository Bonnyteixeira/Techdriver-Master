import { Car, Bike, Package, Star, TrendingUp, TrendingDown } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface Categoria {
  id: string;
  nome: string;
  icone: React.ReactNode;
  corridas: number;
  receitaMedia: number;
  avaliacao: number;
  cancelamentos: number;
  crescimento: number;
  participacao: number;
}

const categorias: Categoria[] = [
  { id: "c1", nome: "Econômico",     icone: <Car size={18} />,     corridas: 4218, receitaMedia: 18.50, avaliacao: 4.5, cancelamentos: 8.2, crescimento: +5.1, participacao: 42 },
  { id: "c2", nome: "Confort",       icone: <Car size={18} />,     corridas: 2890, receitaMedia: 32.00, avaliacao: 4.8, cancelamentos: 4.1, crescimento: +12.3, participacao: 29 },
  { id: "c3", nome: "Mototáxi",      icone: <Bike size={18} />,    corridas: 1540, receitaMedia: 12.80, avaliacao: 4.3, cancelamentos: 11.5, crescimento: -2.1, participacao: 15 },
  { id: "c4", nome: "Entrega",       icone: <Package size={18} />, corridas: 890,  receitaMedia: 22.40, avaliacao: 4.6, cancelamentos: 5.8, crescimento: +28.7, participacao: 9 },
  { id: "c5", nome: "Agendada",      icone: <Car size={18} />,     corridas: 462,  receitaMedia: 45.00, avaliacao: 4.9, cancelamentos: 1.2, crescimento: +8.9, participacao: 5 },
];

const totalCorridas = categorias.reduce((s, c) => s + c.corridas, 0);

const CategoriasMaisUsadas: React.FC = () => {
  const maisUsada     = categorias.reduce((a, b) => a.corridas > b.corridas ? a : b);
  const maiorReceita  = categorias.reduce((a, b) => a.receitaMedia > b.receitaMedia ? a : b);
  const maiorCrescimento = categorias.reduce((a, b) => a.crescimento > b.crescimento ? a : b);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Categorias Mais Usadas</h2>
        <p className="text-neutral-400 text-sm mt-1">Análise de demanda e desempenho por categoria de serviço.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Car size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Mais Demandada</p></div>
          <p className="text-lg font-bold text-blue-400">{maisUsada.nome}</p>
          <p className="text-xs text-neutral-600">{maisUsada.corridas.toLocaleString("pt-BR")} corridas</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Maior Receita Média</p>
          <p className="text-lg font-bold text-green-400">{maiorReceita.nome}</p>
          <p className="text-xs text-neutral-600">{fmtBRL(maiorReceita.receitaMedia)} por corrida</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Maior Crescimento</p></div>
          <p className="text-lg font-bold text-amber-400">{maiorCrescimento.nome}</p>
          <p className="text-xs text-neutral-600">+{maiorCrescimento.crescimento.toFixed(1)}% vs mês anterior</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Participação de Mercado</h3>
        <div className="h-4 rounded-full overflow-hidden flex mb-3">
          {categorias.map((c, i) => {
            const cores = ["bg-blue-600", "bg-green-600", "bg-amber-600", "bg-purple-600", "bg-orange-600"];
            return <div key={c.id} className={`${cores[i]} h-full`} style={{ width: `${c.participacao}%` }} />;
          })}
        </div>
        <div className="flex gap-4 flex-wrap">
          {categorias.map((c, i) => {
            const cores = ["bg-blue-600", "bg-green-600", "bg-amber-600", "bg-purple-600", "bg-orange-600"];
            return (
              <span key={c.id} className="flex items-center gap-1.5 text-xs text-neutral-400">
                <span className={`w-2 h-2 rounded-full ${cores[i]}`} />{c.nome} {c.participacao}%
              </span>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Categoria</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Participação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Receita Média</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Avaliação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Cancelamento</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Crescimento</th>
            </tr>
          </thead>
          <tbody>
            {categorias.sort((a, b) => b.corridas - a.corridas).map(c => (
              <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-neutral-500">{c.icone}</span>
                    <span className="font-medium">{c.nome}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-bold">{c.corridas.toLocaleString("pt-BR")}</td>
                <td className="px-4 py-3 text-right text-neutral-400">{c.participacao}%</td>
                <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(c.receitaMedia)}</td>
                <td className="px-4 py-3 text-right text-amber-400"><span className="flex items-center justify-end gap-1"><Star size={10} fill="currentColor" />{c.avaliacao.toFixed(1)}</span></td>
                <td className="px-4 py-3 text-right"><span className={c.cancelamentos > 8 ? "text-red-400" : c.cancelamentos > 5 ? "text-amber-400" : "text-green-400"}>{c.cancelamentos.toFixed(1)}%</span></td>
                <td className="px-4 py-3 text-right">
                  <span className={`flex items-center justify-end gap-1 ${c.crescimento >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {c.crescimento >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                    {c.crescimento >= 0 ? "+" : ""}{c.crescimento.toFixed(1)}%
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

export default CategoriasMaisUsadas;
