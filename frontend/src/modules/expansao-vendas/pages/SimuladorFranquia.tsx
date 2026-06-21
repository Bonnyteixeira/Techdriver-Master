import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const ufs = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

const fmt = (val: number) =>
  val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const INVESTIMENTO_INICIAL = 150000;
const ROYALTY_PCT = 0.15;
const CUSTO_PCT = 0.30;

const SimuladorFranquia: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    cidade: "",
    estado: "SP",
    populacao: "",
    motoristas: "",
    ticketMedio: "",
    corridasMes: "",
    modelo: "comissao",
    comissaoPct: "15",
    mensalidadeValor: "",
    diariaValor: "",
  });

  const set = (field: string, value: string) => setForm((p) => ({ ...p, [field]: value }));

  const resultados = useMemo(() => {
    const motoristas = Number(form.motoristas) || 0;
    const ticket = Number(form.ticketMedio) || 0;
    const corridas = Number(form.corridasMes) || 0;

    let receitaBruta = 0;
    if (form.modelo === "comissao") {
      const pct = Number(form.comissaoPct) / 100;
      receitaBruta = motoristas * ticket * corridas * pct;
    } else if (form.modelo === "mensalidade") {
      receitaBruta = motoristas * (Number(form.mensalidadeValor) || 0);
    } else if (form.modelo === "diaria") {
      receitaBruta = motoristas * (Number(form.diariaValor) || 0) * 22;
    }

    const receitaAnual = receitaBruta * 12;
    const royalties = receitaBruta * ROYALTY_PCT;
    const custo = receitaBruta * CUSTO_PCT;
    const lucroLiquido = receitaBruta - royalties - custo;
    const retornoMeses = lucroLiquido > 0 ? Math.ceil(INVESTIMENTO_INICIAL / lucroLiquido) : 0;
    const crescimento = motoristas > 0 ? Math.round((Number(form.populacao) / motoristas) * 0.01 * 100) / 100 : 0;

    return { receitaBruta, receitaAnual, royalties, custo, lucroLiquido, retornoMeses, crescimento };
  }, [form]);

  const inputClass = "w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#0055FF]";
  const labelClass = "block text-xs text-neutral-400 mb-1";

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-400 hover:text-white transition">
        <ArrowLeft size={22} />
        <span className="text-sm">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-2">Simulador de Franquia</h1>
      <p className="text-neutral-400 text-sm mb-8">Calcule o potencial de receita de uma franquia TechDriver.</p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Formulário */}
        <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
          <h2 className="font-semibold mb-5 text-lg">Parâmetros da Franquia</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Cidade</label>
              <input className={inputClass} value={form.cidade} onChange={(e) => set("cidade", e.target.value)} placeholder="Nome da cidade" />
            </div>
            <div>
              <label className={labelClass}>Estado</label>
              <select className={inputClass} value={form.estado} onChange={(e) => set("estado", e.target.value)}>
                {ufs.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>População Estimada</label>
              <input type="number" className={inputClass} value={form.populacao} onChange={(e) => set("populacao", e.target.value)} placeholder="500000" />
            </div>
            <div>
              <label className={labelClass}>Motoristas Estimados</label>
              <input type="number" className={inputClass} value={form.motoristas} onChange={(e) => set("motoristas", e.target.value)} placeholder="200" />
            </div>
            <div>
              <label className={labelClass}>Ticket Médio por Corrida (R$)</label>
              <input type="number" className={inputClass} value={form.ticketMedio} onChange={(e) => set("ticketMedio", e.target.value)} placeholder="18" />
            </div>
            <div>
              <label className={labelClass}>Corridas por Motorista/Mês</label>
              <input type="number" className={inputClass} value={form.corridasMes} onChange={(e) => set("corridasMes", e.target.value)} placeholder="120" />
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Modelo de Cobrança</label>
              <div className="flex gap-4 mt-1">
                {[
                  { val: "comissao", label: "Comissão %" },
                  { val: "mensalidade", label: "Mensalidade Fixa" },
                  { val: "diaria", label: "Diária" },
                ].map((opt) => (
                  <label key={opt.val} className="flex items-center gap-2 cursor-pointer text-sm">
                    <input type="radio" value={opt.val} checked={form.modelo === opt.val} onChange={(e) => set("modelo", e.target.value)} className="accent-[#0055FF]" />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            {form.modelo === "comissao" && (
              <div>
                <label className={labelClass}>% da Franqueadora</label>
                <input type="number" className={inputClass} value={form.comissaoPct} onChange={(e) => set("comissaoPct", e.target.value)} placeholder="15" />
              </div>
            )}
            {form.modelo === "mensalidade" && (
              <div>
                <label className={labelClass}>Valor por Motorista (R$)</label>
                <input type="number" className={inputClass} value={form.mensalidadeValor} onChange={(e) => set("mensalidadeValor", e.target.value)} placeholder="150" />
              </div>
            )}
            {form.modelo === "diaria" && (
              <div>
                <label className={labelClass}>Valor por Dia (R$)</label>
                <input type="number" className={inputClass} value={form.diariaValor} onChange={(e) => set("diariaValor", e.target.value)} placeholder="8" />
              </div>
            )}
          </div>
        </div>

        {/* Resultados */}
        <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6">
          <h2 className="font-semibold mb-5 text-lg">Resultados Estimados</h2>
          <div className="flex flex-col gap-4">
            {[
              { label: "Receita Bruta Mensal", valor: fmt(resultados.receitaBruta), cor: "text-blue-400" },
              { label: "Receita Anual Estimada", valor: fmt(resultados.receitaAnual), cor: "text-purple-400" },
              { label: "Royalties para Franqueadora (15%)", valor: fmt(resultados.royalties), cor: "text-yellow-400" },
              { label: "Custo Estimado de Operação (30%)", valor: fmt(resultados.custo), cor: "text-red-400" },
              { label: "Lucro Líquido Mensal Estimado", valor: fmt(resultados.lucroLiquido), cor: "text-green-400" },
              {
                label: "Prazo de Retorno do Investimento",
                valor: resultados.retornoMeses > 0 ? `${resultados.retornoMeses} meses` : "—",
                cor: "text-teal-400",
              },
              {
                label: "Potencial de Crescimento",
                valor: resultados.crescimento > 0 ? `${resultados.crescimento}x` : "—",
                cor: "text-orange-400",
              },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between py-3 border-b border-neutral-800 last:border-0">
                <span className="text-sm text-neutral-300">{item.label}</span>
                <span className={`font-bold text-lg ${item.cor}`}>{item.valor}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 p-3 bg-neutral-800 rounded-lg">
            <p className="text-xs text-neutral-500">Investimento inicial base: <span className="text-neutral-300 font-medium">{fmt(INVESTIMENTO_INICIAL)}</span></p>
          </div>

          <button
            onClick={() => alert("Geração de relatório será disponibilizada em breve.")}
            className="w-full mt-4 px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 rounded-lg text-sm font-semibold transition"
          >
            Gerar Relatório
          </button>
        </div>
      </div>
    </div>
  );
};

export default SimuladorFranquia;
