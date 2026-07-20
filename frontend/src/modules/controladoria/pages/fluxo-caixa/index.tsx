import React, { useEffect, useMemo, useState } from "react";
import { PiggyBank, ArrowDownCircle, ArrowUpCircle, Wallet as WalletIcon } from "lucide-react";
import { receitasManuaisService, ReceitaManual, despesasService, Despesa } from "../../../../services/controladoria-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatTile } from "../../components/shared";
import { useReceitasAutomaticas } from "../../hooks";

type Visao = "DIARIO" | "SEMANAL" | "MENSAL" | "ANUAL";
const VISOES: { value: Visao; label: string; dias: number }[] = [
  { value: "DIARIO", label: "Diário", dias: 1 },
  { value: "SEMANAL", label: "Semanal", dias: 7 },
  { value: "MENSAL", label: "Mensal", dias: 30 },
  { value: "ANUAL", label: "Anual", dias: 365 },
];

interface Lancamento { data: string; descricao: string; categoria: string; entrada: number; saida: number; }

const SALDO_INICIAL = 0;

const FluxoCaixa: React.FC = () => {
  const rede = useRedeVisao();
  const [visao, setVisao] = useState<Visao>("MENSAL");
  const { receitas: automaticas, despesas: despesasAuto, loading: loadingAuto } = useReceitasAutomaticas(rede.tenantId, rede.isMaster, rede.tenants);
  const [manuais, setManuais] = useState<ReceitaManual[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([receitasManuaisService.list(rede.tenantId), despesasService.list(rede.tenantId)])
      .then(([r, d]) => { setManuais(r); setDespesas(d); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const dias = VISOES.find((v) => v.value === visao)!.dias;
  const limiteMs = dias * 24 * 3600 * 1000;
  const agora = Date.now();

  const lancamentos = useMemo(() => {
    const lista: Lancamento[] = [];
    automaticas.forEach((r) => { if (agora - new Date(r.data).getTime() <= limiteMs) lista.push({ data: r.data, descricao: r.descricao, categoria: r.categoria, entrada: r.valor, saida: 0 }); });
    manuais.forEach((r) => { if (agora - new Date(r.data).getTime() <= limiteMs) lista.push({ data: r.data, descricao: r.descricao, categoria: r.categoria, entrada: r.valor, saida: 0 }); });
    despesas.filter((d) => d.status === "PAGO" && d.dataPagamento).forEach((d) => {
      if (agora - new Date(d.dataPagamento!).getTime() <= limiteMs) lista.push({ data: d.dataPagamento!, descricao: d.descricao, categoria: d.categoria, entrada: 0, saida: d.valor });
    });
    despesasAuto.forEach((d) => { if (agora - new Date(d.data).getTime() <= limiteMs) lista.push({ data: d.data, descricao: d.descricao, categoria: d.categoria, entrada: 0, saida: d.valor }); });
    return lista.sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime());
  }, [automaticas, manuais, despesas, despesasAuto, limiteMs, agora]);

  const linhasComSaldo = useMemo(() => {
    let saldo = SALDO_INICIAL;
    return lancamentos.map((l) => { saldo += l.entrada - l.saida; return { ...l, saldo }; });
  }, [lancamentos]);

  const entradas = lancamentos.reduce((s, l) => s + l.entrada, 0);
  const saidas = lancamentos.reduce((s, l) => s + l.saida, 0);
  const saldoAtual = SALDO_INICIAL + entradas - saidas;
  const carregando = loading || loadingAuto;

  return (
    <div className="space-y-4 p-6 text-white">
      <ControladoriaPageHeader title="Fluxo de Caixa" subtitle="Entradas e saídas consolidadas — receitas e despesas pagas." />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<PiggyBank size={18} />} label="Saldo Inicial" value={fmtBRL(SALDO_INICIAL)} accent="text-neutral-400" />
        <StatTile icon={<ArrowUpCircle size={18} />} label="Entradas" value={carregando ? "—" : fmtBRL(entradas)} accent="text-emerald-400" />
        <StatTile icon={<ArrowDownCircle size={18} />} label="Saídas" value={carregando ? "—" : fmtBRL(saidas)} accent="text-red-400" />
        <StatTile icon={<WalletIcon size={18} />} label="Saldo Atual" value={carregando ? "—" : fmtBRL(saldoAtual)} accent={saldoAtual >= 0 ? "text-emerald-400" : "text-red-400"} />
      </div>

      <SectionCard
        title="Lançamentos"
        actions={
          <div className="flex gap-1.5">
            {VISOES.map((v) => (
              <button key={v.value} onClick={() => setVisao(v.value)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${visao === v.value ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{v.label}</button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Data</th><th className="px-4 py-2.5">Descrição</th><th className="px-4 py-2.5">Categoria</th>
                <th className="px-4 py-2.5 text-right">Entrada</th><th className="px-4 py-2.5 text-right">Saída</th><th className="px-4 py-2.5 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : linhasComSaldo.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-400">Nenhum lançamento no período selecionado.</td></tr>
              ) : linhasComSaldo.map((l, i) => (
                <tr key={i} className="border-b border-neutral-800">
                  <td className="px-4 py-2.5 text-neutral-400">{fmtDate(l.data)}</td>
                  <td className="px-4 py-2.5 font-semibold text-white">{l.descricao}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{l.categoria}</td>
                  <td className="px-4 py-2.5 text-right text-emerald-400">{l.entrada > 0 ? fmtBRL(l.entrada) : "—"}</td>
                  <td className="px-4 py-2.5 text-right text-red-400">{l.saida > 0 ? fmtBRL(l.saida) : "—"}</td>
                  <td className={`px-4 py-2.5 text-right font-semibold ${l.saldo >= 0 ? "text-neutral-200" : "text-red-400"}`}>{fmtBRL(l.saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default FluxoCaixa;
