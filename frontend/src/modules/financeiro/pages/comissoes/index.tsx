import React, { useEffect, useMemo, useState } from "react";
import { Download, CalendarDays, CalendarRange, Calendar } from "lucide-react";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { fmtBRL } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, StatTile, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

const PAGE_SIZE = 10;

const Comissoes: React.FC = () => {
  const rede = useRedeVisao();
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarCorridas({ tenantId: rede.tenantId, status: "FINALIZADA", limit: 500 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([c, m]) => { setCorridas(c.data); setMotoristas(m.data); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);

  const { comDia, comSemana, comMes } = useMemo(() => {
    const agora = new Date();
    const inicioDia = new Date(agora); inicioDia.setHours(0, 0, 0, 0);
    const inicioSemana = new Date(agora); inicioSemana.setDate(agora.getDate() - 7);
    const inicioMes = new Date(agora); inicioMes.setDate(agora.getDate() - 30);
    let dia = 0, semana = 0, mes = 0;
    corridas.forEach((c) => {
      const d = new Date(c.createdAt);
      const comissao = c.comissaoPlataforma ?? 0;
      if (d >= inicioDia) dia += comissao;
      if (d >= inicioSemana) semana += comissao;
      if (d >= inicioMes) mes += comissao;
    });
    return { comDia: dia, comSemana: semana, comMes: mes };
  }, [corridas]);

  const totalPaginas = Math.max(1, Math.ceil(corridas.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = corridas.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => corridas.map((c) => {
    const valor = c.valorTotal ?? 0;
    const comissao = c.comissaoPlataforma ?? 0;
    const pct = valor > 0 ? (comissao / valor) * 100 : 0;
    return [`#${c.id.slice(0, 8).toUpperCase()}`, c.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? "—" : "—", valor.toFixed(2), `${pct.toFixed(1)}%`, comissao.toFixed(2)];
  });
  const header = ["Corrida", "Motorista", "Valor Corrida", "Percentual", "Valor Retido"];

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader
        title="Comissões"
        subtitle="Modelo de cobrança percentual sobre o valor da corrida."
        helpKey="financeiro.comissoes"
        actions={
          <>
            <button onClick={() => exportarCsv("comissoes", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> CSV</button>
            <button onClick={() => exportarExcel("comissoes", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> Excel</button>
            <button onClick={() => void exportarPdf("comissoes", "Comissões", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> PDF</button>
          </>
        }
      />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile icon={<CalendarDays size={18} />} label="Comissão do Dia" value={loading ? "—" : fmtBRL(comDia)} accent="#00C896" />
        <StatTile icon={<CalendarRange size={18} />} label="Comissão da Semana" value={loading ? "—" : fmtBRL(comSemana)} accent="#3C82FF" />
        <StatTile icon={<Calendar size={18} />} label="Comissão do Mês" value={loading ? "—" : fmtBRL(comMes)} accent="#A855F7" />
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950 shadow-[0_16px_40px_-28px_#3C82FF55]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Corrida</th>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3 text-right">Valor Corrida</th>
              <th className="px-4 py-3 text-right">Percentual</th>
              <th className="px-4 py-3 text-right">Valor Retido</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando comissões...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma corrida finalizada encontrada.</td></tr>
            ) : pageItems.map((c) => {
              const valor = c.valorTotal ?? 0;
              const comissao = c.comissaoPlataforma ?? 0;
              const pct = valor > 0 ? (comissao / valor) * 100 : 0;
              return (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs text-white">#{c.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? "—" : "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(valor)}</td>
                  <td className="px-4 py-2.5 align-middle text-right text-neutral-400">{pct.toFixed(1)}%</td>
                  <td className="px-4 py-2.5 align-middle text-right font-semibold text-emerald-400">{fmtBRL(comissao)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {!loading && corridas.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {corridas.length} corridas</span>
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

export default Comissoes;
