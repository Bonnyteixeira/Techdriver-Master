import React, { useEffect, useMemo, useState } from "react";
import { Download, Banknote, Clock3, Users, Info } from "lucide-react";
import { listarMotoristas } from "../../../../services/motoristas.service";
import { gerarDiarias, DiariaPagamento, configuracoesFinanceiroService } from "../../../../services/financeiro-mock.service";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, SectionCard, StatTile, DiariaStatusBadge, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

const PAGE_SIZE = 10;

const Diarias: React.FC = () => {
  const rede = useRedeVisao();
  const [diarias, setDiarias] = useState<DiariaPagamento[]>([]);
  const [motoristasAtivos, setMotoristasAtivos] = useState(0);
  const [pixObrigatorio, setPixObrigatorio] = useState(true);
  const [liberacaoAutomatica, setLiberacaoAutomatica] = useState(true);
  const [loading, setLoading] = useState(true);
  const [statusFiltro, setStatusFiltro] = useState<DiariaPagamento["status"] | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarMotoristas({ tenantId: rede.tenantId, status: "ATIVO", limit: 300 }),
      configuracoesFinanceiroService.get(),
    ]).then(([m, cfg]) => {
      setMotoristasAtivos(m.data.length);
      setDiarias(gerarDiarias(m.data.map((mo) => ({ id: mo.id, name: mo.name, tenantId: mo.tenantId })), 25, 14));
      setPixObrigatorio(cfg.pixObrigatorioDiarias);
      setLiberacaoAutomatica(cfg.liberacaoAutomaticaDiarias);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const filtradas = useMemo(
    () => diarias.filter((d) => statusFiltro === "TODOS" || d.status === statusFiltro),
    [diarias, statusFiltro]
  );

  const recebidas = diarias.filter((d) => d.status === "PAGA");
  const pendentes = diarias.filter((d) => d.status === "PENDENTE");

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtradas.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => filtradas.map((d) => [d.motoristaNome, fmtDate(d.data), d.valor.toFixed(2), d.status]);
  const header = ["Motorista", "Data", "Valor", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader
        title="Diárias"
        subtitle="Exclusivo para motoristas do modelo Diária."
        actions={
          <>
            <button onClick={() => exportarCsv("diarias", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> CSV</button>
            <button onClick={() => exportarExcel("diarias", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> Excel</button>
            <button onClick={() => void exportarPdf("diarias", "Diárias", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> PDF</button>
          </>
        }
      />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
        <Info size={15} className="mt-0.5 shrink-0" />
        <p>
          Histórico ilustrativo — o backend ainda não registra pagamentos de diária individualmente (apenas o modelo de cobrança do motorista). Regra vigente: pagamento
          {" "}{pixObrigatorio ? "exclusivamente via PIX" : "por qualquer meio habilitado"}, com liberação {liberacaoAutomatica ? "automática" : "manual"} após confirmação.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile icon={<Banknote size={18} />} label="Diárias Recebidas" value={loading ? "—" : fmtBRL(recebidas.reduce((s, d) => s + d.valor, 0))} accent="text-emerald-400" />
        <StatTile icon={<Clock3 size={18} />} label="Diárias Pendentes" value={loading ? "—" : pendentes.length} accent="text-amber-400" />
        <StatTile icon={<Users size={18} />} label="Motoristas Ativos" value={loading ? "—" : motoristasAtivos} accent="text-[#3C82FF]" />
      </div>

      <div className="flex items-center gap-2">
        <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
        <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
          <option value="TODOS">Todos</option>
          <option value="PAGA">Paga</option>
          <option value="PENDENTE">Pendente</option>
        </select>
      </div>

      <SectionCard title="Histórico de Diárias">
        <div className="overflow-hidden rounded-xl border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Motorista</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-neutral-500">Carregando diárias...</td></tr>
              ) : pageItems.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-neutral-400">Nenhuma diária encontrada.</td></tr>
              ) : pageItems.map((d) => (
                <tr key={d.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle text-white">{d.motoristaNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(d.data)}</td>
                  <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(d.valor)}</td>
                  <td className="px-4 py-2.5 align-middle"><DiariaStatusBadge status={d.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && filtradas.length > 0 && (
            <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
              <span>Página {paginaSegura} de {totalPaginas} · {filtradas.length} registros</span>
              <div className="flex gap-1.5">
                <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
                <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
              </div>
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
};

export default Diarias;
