import React, { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { listarTransacoesRede, WalletTransaction } from "../../../../services/wallets.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const TIPO_LABEL: Record<WalletTransaction["type"], string> = {
  CREDITO: "Crédito", DEBITO: "Débito", SAQUE: "Saque", ESTORNO: "Estorno", COMISSAO: "Comissão", ROYALTY: "Royalty",
};

const ENTRADA_TIPOS: WalletTransaction["type"][] = ["CREDITO", "COMISSAO"];

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";
const PAGE_SIZE = 15;

const ExtratoFinanceiro: React.FC = () => {
  const rede = useRedeVisao();
  const [transacoes, setTransacoes] = useState<WalletTransaction[]>([]);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [tipoFiltro, setTipoFiltro] = useState<WalletTransaction["type"] | "TODOS">("TODOS");
  const [franquia, setFranquia] = useState<string>("TODAS");
  const [pagina, setPagina] = useState(1);

  const { loading } = useCarregamento(() => {
    return listarTransacoesRede({ tenantId: rede.tenantId, limit: 500 })
      .then((r) => setTransacoes(r.data));
  }, [rede.tenantId]);

  const filtradas = useMemo(() => {
    const agora = new Date();
    const limiteDias: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90 };
    return transacoes.filter((t) => {
      if (tipoFiltro !== "TODOS" && t.type !== tipoFiltro) return false;
      if (franquia !== "TODAS" && t.tenantId !== franquia) return false;
      const dias = limiteDias[periodo];
      if (dias != null) {
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(t.createdAt) < limite) return false;
      }
      return true;
    });
  }, [transacoes, periodo, tipoFiltro, franquia]);

  // saldo corrente calculado em ordem cronológica ascendente, depois invertido para exibição (mais recentes primeiro)
  const comSaldo = useMemo(() => {
    const asc = [...filtradas].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    // Loop explícito (não .map com closure mutando `saldo`) — o acumulador fica
    // local ao cálculo e não pode ser reatribuído depois do render.
    const linhas: { t: (typeof asc)[number]; entrada: number; saida: number; saldo: number }[] = [];
    let saldo = 0;
    for (const t of asc) {
      const entrada = ENTRADA_TIPOS.includes(t.type) ? Number(t.amount) : 0;
      const saida = ENTRADA_TIPOS.includes(t.type) ? 0 : Number(t.amount);
      saldo += entrada - saida;
      linhas.push({ t, entrada, saida, saldo });
    }
    return linhas.reverse();
  }, [filtradas]);

  const totalPaginas = Math.max(1, Math.ceil(comSaldo.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = comSaldo.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const franquiaNome = (tenantId: string) => rede.tenants.find((tt) => tt.id === tenantId)?.name ?? (rede.isMaster ? tenantId.slice(0, 8) : "Sua Franquia");

  const linhasExport = () => comSaldo.map(({ t, entrada, saida, saldo }) => [fmtDateTime(t.createdAt), t.description ?? TIPO_LABEL[t.type], TIPO_LABEL[t.type], entrada ? entrada.toFixed(2) : "", saida ? saida.toFixed(2) : "", saldo.toFixed(2)]);
  const header = ["Data", "Descrição", "Tipo", "Entrada", "Saída", "Saldo"];

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader
        title="Extrato Financeiro"
        subtitle="Histórico completo de movimentações financeiras da rede."
        actions={
          <>
            <button onClick={() => exportarCsv("extrato-financeiro", header, linhasExport())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> CSV</button>
            <button onClick={() => exportarExcel("extrato-financeiro", header, linhasExport())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> Excel</button>
            <button onClick={() => void exportarPdf("extrato-financeiro", "Extrato Financeiro", header, linhasExport())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> PDF</button>
          </>
        }
      />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-[#3C82FF]/20 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3 shadow-[0_12px_32px_-24px_#3C82FF55]">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-32 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Período</label>
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value as Periodo); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias", "90 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="w-32 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Tipo</label>
            <select value={tipoFiltro} onChange={(e) => { setTipoFiltro(e.target.value as typeof tipoFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {(Object.keys(TIPO_LABEL) as WalletTransaction["type"][]).map((t) => <option key={t} value={t}>{TIPO_LABEL[t]}</option>)}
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
        </div>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950 shadow-[0_16px_40px_-28px_#3C82FF55]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Descrição</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3 text-right">Entrada</th>
              <th className="px-4 py-3 text-right">Saída</th>
              <th className="px-4 py-3 text-right">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando extrato...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma movimentação encontrada.</td></tr>
            ) : pageItems.map(({ t, entrada, saida, saldo }) => (
              <tr key={t.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(t.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{t.description ?? franquiaNome(t.tenantId)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{TIPO_LABEL[t.type]}</td>
                <td className="px-4 py-2.5 align-middle text-right text-emerald-400">{entrada ? fmtBRL(entrada) : "—"}</td>
                <td className="px-4 py-2.5 align-middle text-right text-red-400">{saida ? fmtBRL(saida) : "—"}</td>
                <td className="px-4 py-2.5 align-middle text-right font-semibold text-white">{fmtBRL(saldo)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && comSaldo.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {comSaldo.length} movimentações</span>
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

export default ExtratoFinanceiro;
