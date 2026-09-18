import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { listarPagamentos, Payment, PaymentMethod } from "../../../../services/payments.service";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../../services/veiculos.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

const METODO_LABEL: Record<PaymentMethod, string> = {
  CARTAO_CREDITO: "Cartão de Crédito", CARTAO_DEBITO: "Cartão de Débito", PIX: "PIX", DINHEIRO: "Dinheiro", CARTEIRA: "Carteira Digital", BOLETO: "Boleto",
};

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";
const PAGE_SIZE = 10;

const Receitas: React.FC = () => {
  const rede = useRedeVisao();
  const [pagamentos, setPagamentos] = useState<Payment[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [loading, setLoading] = useState(true);

  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [categoria, setCategoria] = useState<VeiculoCategoria | "TODAS">("TODAS");
  const [franquia, setFranquia] = useState<string>("TODAS");
  const [formaOperacao, setFormaOperacao] = useState<PaymentMethod | "TODAS">("TODAS");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarPagamentos({ tenantId: rede.tenantId, status: "APROVADO", limit: 500 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([p, c, v]) => { setPagamentos(p.data); setCorridas(c.data); setVeiculos(v.data); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const corridaPorId = useMemo(() => new Map(corridas.map((c) => [c.id, c])), [corridas]);
  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);

  const filtrados = useMemo(() => {
    const agora = new Date();
    const limiteDias: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90 };
    return pagamentos.filter((p) => {
      if (franquia !== "TODAS" && p.tenantId !== franquia) return false;
      if (formaOperacao !== "TODAS" && p.method !== formaOperacao) return false;
      const dias = limiteDias[periodo];
      if (dias != null) {
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(p.createdAt) < limite) return false;
      }
      if (categoria !== "TODAS") {
        const corrida = corridaPorId.get(p.rideId);
        const veiculo = corrida?.veiculoId ? veiculoPorId.get(corrida.veiculoId) : null;
        if (!veiculo || veiculo.categoria !== categoria) return false;
      }
      return true;
    });
  }, [pagamentos, periodo, categoria, franquia, formaOperacao, corridaPorId, veiculoPorId]);

  const totalBruto = filtrados.reduce((s, p) => s + Number(p.amount), 0);
  const totalTaxas = filtrados.reduce((s, p) => s + Number(p.platformFee), 0);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => filtrados.map((p) => [
    fmtDateTime(p.createdAt),
    `Corrida #${p.rideId.slice(0, 8).toUpperCase()}`,
    METODO_LABEL[p.method],
    rede.tenants.find((t) => t.id === p.tenantId)?.name ?? p.tenantId,
    Number(p.amount).toFixed(2),
    Number(p.platformFee).toFixed(2),
    (Number(p.amount) - Number(p.platformFee)).toFixed(2),
  ]);
  const header = ["Data", "Descrição", "Origem", "Franquia", "Valor Bruto", "Taxas", "Valor Líquido"];

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader
        title="Receitas"
        subtitle="Central de receitas da plataforma."
        actions={
          <>
            <button onClick={() => exportarCsv("receitas", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> CSV</button>
            <button onClick={() => exportarExcel("receitas", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> Excel</button>
            <button onClick={() => void exportarPdf("receitas", "Receitas", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> PDF</button>
          </>
        }
      />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-800/40 bg-neutral-900 px-4 py-3">
          <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Valor Bruto (filtro atual)</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">{fmtBRL(totalBruto)}</p>
        </div>
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3">
          <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Taxas Retidas</p>
          <p className="mt-1 text-2xl font-bold text-white">{fmtBRL(totalTaxas)}</p>
        </div>
      </div>

      <div className="rounded-xl border border-[#3C82FF]/20 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3 shadow-[0_12px_32px_-24px_#3C82FF55]">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-32 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Período</label>
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value as Periodo); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias", "90 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
            <select value={categoria} onChange={(e) => { setCategoria(e.target.value as typeof categoria); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {(Object.keys(CATEGORIA_LABEL) as VeiculoCategoria[]).map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
            </select>
          </div>
          {rede.isMaster && !rede.tenantId && (
            <div className="w-40 shrink-0 space-y-1">
              <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Franquia</label>
              <select value={franquia} onChange={(e) => { setFranquia(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
                <option value="TODAS">Todas</option>
                {rede.tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          )}
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Forma de Operação</label>
            <select value={formaOperacao} onChange={(e) => { setFormaOperacao(e.target.value as typeof formaOperacao); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {(Object.keys(METODO_LABEL) as PaymentMethod[]).map((m) => <option key={m} value={m}>{METODO_LABEL[m]}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950 shadow-[0_16px_40px_-28px_#3C82FF55]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Descrição</th>
              <th className="px-4 py-3">Origem</th>
              <th className="px-4 py-3">Franquia</th>
              <th className="px-4 py-3 text-right">Valor Bruto</th>
              <th className="px-4 py-3 text-right">Taxas</th>
              <th className="px-4 py-3 text-right">Valor Líquido</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando receitas...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma receita encontrada para este filtro.</td></tr>
            ) : pageItems.map((p) => (
              <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(p.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle font-mono text-xs text-white">Corrida #{p.rideId.slice(0, 8).toUpperCase()}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{METODO_LABEL[p.method]}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{rede.tenants.find((t) => t.id === p.tenantId)?.name ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(Number(p.amount))}</td>
                <td className="px-4 py-2.5 align-middle text-right text-neutral-400">{fmtBRL(Number(p.platformFee))}</td>
                <td className="px-4 py-2.5 align-middle text-right font-semibold text-emerald-400">{fmtBRL(Number(p.amount) - Number(p.platformFee))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} receitas</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Receitas;
