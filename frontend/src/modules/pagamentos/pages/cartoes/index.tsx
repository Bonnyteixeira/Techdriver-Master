import React, { useEffect, useMemo, useState } from "react";
import { Download, CreditCard, Landmark, CheckCircle2, XCircle } from "lucide-react";
import { listarPagamentos, Payment } from "../../../../services/payments.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { detalheCartao } from "../../../../services/pagamentos-mock.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, SectionCard, StatTile, PagamentoStatusBadge, exportarCsv } from "../../components/shared";

const PAGE_SIZE = 10;

const Cartoes: React.FC = () => {
  const rede = useRedeVisao();
  const [pagamentos, setPagamentos] = useState<Payment[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarPagamentos({ tenantId: rede.tenantId, limit: 500 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([p, u]) => {
      setPagamentos(p.data.filter((x) => x.method === "CARTAO_CREDITO" || x.method === "CARTAO_DEBITO"));
      setPassageiros(u.data);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);

  const credito = pagamentos.filter((p) => p.method === "CARTAO_CREDITO").length;
  const debito = pagamentos.filter((p) => p.method === "CARTAO_DEBITO").length;
  const aprovados = pagamentos.filter((p) => p.status === "APROVADO").length;
  const recusados = pagamentos.filter((p) => p.status === "RECUSADO").length;

  const parcelamento = useMemo(() => {
    const contagem: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    pagamentos.forEach((p) => { contagem[detalheCartao(p.id).parcelas]++; });
    return contagem;
  }, [pagamentos]);

  const totalPaginas = Math.max(1, Math.ceil(pagamentos.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = pagamentos.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => pagamentos.map((p) => {
    const d = detalheCartao(p.id);
    return [`#${p.id.slice(0, 8).toUpperCase()}`, passageiroPorId.get(p.passengerId)?.name ?? "—", d.bandeira, `${d.parcelas}x`, Number(p.amount).toFixed(2), p.status];
  });
  const header = ["Código", "Usuário", "Bandeira", "Parcelas", "Valor", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader
        title="Cartões"
        subtitle="Controle de pagamentos em cartão de crédito e débito."
        helpKey="pagamentos.cartoes"
        actions={<button onClick={() => exportarCsv("cartoes", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <PagamentosTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<CreditCard size={18} />} label="Crédito" value={loading ? "—" : credito} accent="text-[#3C82FF]" />
        <StatTile icon={<Landmark size={18} />} label="Débito" value={loading ? "—" : debito} accent="text-purple-400" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Aprovados" value={loading ? "—" : aprovados} accent="text-emerald-400" />
        <StatTile icon={<XCircle size={18} />} label="Recusados" value={loading ? "—" : recusados} accent="text-red-400" />
      </div>

      <SectionCard title="Parcelamento" description="Conforme regras definidas na franquia — dado ilustrativo (o backend ainda não registra parcelas por transação).">
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs text-neutral-300">À Vista: {parcelamento[1]}</span>
          <span className="rounded-full border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs text-neutral-300">2x: {parcelamento[2]}</span>
          <span className="rounded-full border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs text-neutral-300">3x: {parcelamento[3]}</span>
          <span className="rounded-full border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs text-neutral-300">4x: {parcelamento[4]}</span>
        </div>
      </SectionCard>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3">Bandeira</th>
              <th className="px-4 py-3">Parcelas</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando cartões...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum pagamento em cartão encontrado.</td></tr>
            ) : pageItems.map((p) => {
              const d = detalheCartao(p.id);
              return (
                <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{p.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{passageiroPorId.get(p.passengerId)?.name ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{d.bandeira}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{d.parcelas}x</td>
                  <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(Number(p.amount))}</td>
                  <td className="px-4 py-2.5 align-middle"><PagamentoStatusBadge status={p.status} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {!loading && pagamentos.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {pagamentos.length} pagamentos</span>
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

export default Cartoes;
