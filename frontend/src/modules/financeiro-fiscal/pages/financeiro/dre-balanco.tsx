import { fmtBRL } from "../../../../lib/utils";

interface LinhaContabil {
  label: string;
  valor: number;
  indent?: boolean;
  negrito?: boolean;
  separador?: boolean;
}

const dre: LinhaContabil[] = [
  { label: "RECEITA BRUTA",                  valor: 295000, negrito: true },
  { label: "Corridas realizadas",             valor: 218000, indent: true },
  { label: "Assinaturas White Label",         valor: 42000,  indent: true },
  { label: "Royalties recebidos",             valor: 35000,  indent: true },
  { label: "DEDUÇÕES",                        valor: -18200, negrito: true },
  { label: "Devoluções / reembolsos",         valor: -8200,  indent: true },
  { label: "Impostos sobre serviços",         valor: -10000, indent: true },
  { label: "RECEITA LÍQUIDA",                valor: 276800, negrito: true, separador: true },
  { label: "CUSTO DOS SERVIÇOS (CPV)",        valor: -152000, negrito: true },
  { label: "Repasses motoristas (70%)",       valor: -145000, indent: true },
  { label: "Processamento de pagamentos",     valor: -7000,  indent: true },
  { label: "LUCRO BRUTO",                    valor: 124800, negrito: true, separador: true },
  { label: "DESPESAS OPERACIONAIS",           valor: -58000, negrito: true },
  { label: "Infraestrutura / cloud",          valor: -11400, indent: true },
  { label: "Folha de pagamento",              valor: -32000, indent: true },
  { label: "Marketing / aquisição",           valor: -8000,  indent: true },
  { label: "Administrativo / jurídico",       valor: -6600,  indent: true },
  { label: "EBITDA",                         valor: 66800,  negrito: true, separador: true },
  { label: "Depreciação / amortização",       valor: -4200,  indent: true },
  { label: "EBIT",                            valor: 62600,  negrito: true },
  { label: "Resultado financeiro",            valor: -1800,  indent: true },
  { label: "LUCRO ANTES DO IMPOSTO",         valor: 60800,  negrito: true, separador: true },
  { label: "CSLL + IRPJ estimado (15%)",     valor: -9120,  indent: true },
  { label: "LUCRO LÍQUIDO",                  valor: 51680,  negrito: true, separador: true },
];

const DreBalanco: React.FC = () => {
  const margemLiquida = ((51680 / 295000) * 100).toFixed(1);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">DRE — Demonstração do Resultado</h2>
        <p className="text-neutral-400 text-sm mt-1">Período: Junho 2026 (estimado)</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Receita Bruta</p>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(295000)}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Lucro Líquido</p>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(51680)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Margem Líquida</p>
          <p className="text-2xl font-bold text-amber-400">{margemLiquida}%</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-800/50">
              <th className="text-left px-6 py-3 text-xs text-neutral-400 uppercase">Conta</th>
              <th className="text-right px-6 py-3 text-xs text-neutral-400 uppercase">Valor (R$)</th>
              <th className="text-right px-6 py-3 text-xs text-neutral-400 uppercase">AV%</th>
            </tr>
          </thead>
          <tbody>
            {dre.map((linha, i) => (
              <tr key={i} className={`${linha.separador ? "border-t-2 border-neutral-600" : "border-b border-neutral-800/40"} ${linha.negrito && !linha.separador ? "bg-neutral-800/30" : ""}`}>
                <td className={`px-6 py-2.5 ${linha.negrito ? "font-bold text-white" : "text-neutral-400"} ${linha.indent ? "pl-10 text-xs" : ""}`}>
                  {linha.label}
                </td>
                <td className={`px-6 py-2.5 text-right font-mono ${linha.negrito ? "font-bold" : ""} ${linha.valor >= 0 ? "text-white" : "text-red-400"}`}>
                  {fmtBRL(Math.abs(linha.valor))}{linha.valor < 0 ? " D" : " C"}
                </td>
                <td className="px-6 py-2.5 text-right text-xs text-neutral-500">
                  {linha.negrito ? `${((Math.abs(linha.valor) / 295000) * 100).toFixed(1)}%` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DreBalanco;
