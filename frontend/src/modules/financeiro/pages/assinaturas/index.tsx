import React, { useEffect, useMemo, useState } from "react";
import { Download, CheckCircle2, AlertTriangle, Clock3, Banknote, Plus } from "lucide-react";
import { billingPlansService, SubscriptionWithDetails, SubscriptionPaymentMethod, BillingPlan } from "../../../../services/billing-plans.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, SectionCard, StatTile, AssinaturaStatusBadge, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

const FORMA_LABEL: Record<SubscriptionPaymentMethod, string> = {
  A_VISTA: "Pagamento à Vista", DEBITO: "Débito", CREDITO: "Crédito", PARCELADO: "Parcelamento",
};

const PAGE_SIZE = 10;

const Assinaturas: React.FC = () => {
  const rede = useRedeVisao();
  const [assinaturas, setAssinaturas] = useState<SubscriptionWithDetails[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [planos, setPlanos] = useState<BillingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFiltro, setStatusFiltro] = useState<SubscriptionWithDetails["status"] | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [driverId, setDriverId] = useState("");
  const [planId, setPlanId] = useState("");
  const [forma, setForma] = useState<SubscriptionPaymentMethod>("A_VISTA");
  const [parcelas, setParcelas] = useState("1");
  const [criando, setCriando] = useState(false);
  const [erroCriar, setErroCriar] = useState<string | null>(null);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      billingPlansService.listarAssinaturas(rede.tenantId),
      listarMotoristas({ tenantId: rede.tenantId, status: "ATIVO", limit: 300 }),
      rede.tenantId ? billingPlansService.listAll(rede.tenantId) : Promise.resolve([]),
    ]).then(([subs, mot, plans]) => {
      setAssinaturas(subs.filter((a) => a.billingType === "MONTHLY_SUBSCRIPTION"));
      setMotoristas(mot.data);
      setPlanos(plans.filter((p) => p.billingType === "MONTHLY_SUBSCRIPTION"));
    }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const criar = async () => {
    if (!driverId || !planId) return;
    setCriando(true);
    setErroCriar(null);
    try {
      await billingPlansService.criarAssinatura(driverId, planId, undefined, forma, forma === "PARCELADO" ? +parcelas : 1);
      setShowForm(false); setDriverId(""); setPlanId(""); setForma("A_VISTA"); setParcelas("1");
      carregar();
    } catch (err: any) {
      setErroCriar(err?.response?.data?.message || "Não foi possível criar a assinatura.");
    } finally {
      setCriando(false);
    }
  };

  const filtradas = useMemo(
    () => assinaturas.filter((a) => statusFiltro === "TODOS" || a.status === statusFiltro),
    [assinaturas, statusFiltro]
  );

  const ativas = assinaturas.filter((a) => a.status === "ATIVO").length;
  const vencidas = assinaturas.filter((a) => a.status === "EXPIRADO").length;
  const pendentes = assinaturas.filter((a) => a.status === "INATIVO").length;
  const receita = assinaturas.filter((a) => a.status === "ATIVO").reduce((s, a) => s + Number(a.planoValor), 0);

  const detalhamento = useMemo(() => {
    const contagem: Record<SubscriptionPaymentMethod, number> = { A_VISTA: 0, DEBITO: 0, CREDITO: 0, PARCELADO: 0 };
    const porParcelas: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    assinaturas.forEach((a) => {
      contagem[a.paymentMethod]++;
      if (a.paymentMethod === "PARCELADO") porParcelas[a.installments] = (porParcelas[a.installments] ?? 0) + 1;
    });
    return { contagem, porParcelas };
  }, [assinaturas]);

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtradas.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => filtradas.map((a) => [a.motoristaNome, a.planoNome, Number(a.planoValor).toFixed(2), a.paymentMethod === "PARCELADO" ? `${a.installments}x` : "1x", a.status, a.expiresAt ? fmtDate(a.expiresAt) : "Sem vencimento"]);
  const header = ["Motorista", "Plano", "Valor", "Parcelas", "Status", "Vencimento"];

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader
        title="Assinaturas"
        subtitle="Exclusivo para motoristas do modelo Assinatura (mensalidade fixa)."
        actions={
          <>
            <button onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={14} /> Nova Assinatura</button>
            <button onClick={() => exportarCsv("assinaturas", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> CSV</button>
            <button onClick={() => exportarExcel("assinaturas", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> Excel</button>
            <button onClick={() => void exportarPdf("assinaturas", "Assinaturas", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> PDF</button>
          </>
        }
      />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      {showForm && (
        <SectionCard title="Nova Assinatura" description="Vincula um motorista a um plano de mensalidade fixa, com a forma de pagamento escolhida.">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs uppercase tracking-[0.15em] text-neutral-400">Motorista</label>
              <Select value={driverId} onValueChange={setDriverId}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent side="bottom" avoidCollisions={false}>
                  {motoristas.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs uppercase tracking-[0.15em] text-neutral-400">Plano</label>
              <Select value={planId} onValueChange={setPlanId}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent side="bottom" avoidCollisions={false}>
                  {planos.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — {fmtBRL(p.value)}</SelectItem>)}
                </SelectContent>
              </Select>
              {planos.length === 0 && <p className="mt-1 text-xs text-amber-400">Nenhum plano de Assinatura Mensal cadastrado para esta franquia.</p>}
            </div>
            <div>
              <label className="mb-1.5 block text-xs uppercase tracking-[0.15em] text-neutral-400">Forma de Pagamento</label>
              <Select value={forma} onValueChange={(v) => setForma(v as SubscriptionPaymentMethod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent side="bottom" avoidCollisions={false}>
                  {(Object.keys(FORMA_LABEL) as SubscriptionPaymentMethod[]).map((f) => <SelectItem key={f} value={f}>{FORMA_LABEL[f]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {forma === "PARCELADO" && (
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.15em] text-neutral-400">Parcelas</label>
                <Select value={parcelas} onValueChange={setParcelas}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent side="bottom" avoidCollisions={false}>
                    {[1, 2, 3, 4].map((p) => <SelectItem key={p} value={String(p)}>{p}x</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <div className="mt-4 flex gap-2">
            <button onClick={() => void criar()} disabled={!driverId || !planId || criando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{criando ? "Criando..." : "Criar Assinatura"}</button>
            <button onClick={() => { setShowForm(false); setErroCriar(null); }} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
          </div>
          {erroCriar && <p className="mt-2 text-xs text-red-400">{erroCriar}</p>}
        </SectionCard>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<CheckCircle2 size={18} />} label="Assinaturas Ativas" value={loading ? "—" : ativas} accent="#00C896" />
        <StatTile icon={<AlertTriangle size={18} />} label="Assinaturas Vencidas" value={loading ? "—" : vencidas} accent="#EF4444" />
        <StatTile icon={<Clock3 size={18} />} label="Assinaturas Pendentes" value={loading ? "—" : pendentes} accent="#F59E0B" />
        <StatTile icon={<Banknote size={18} />} label="Receita de Assinaturas" value={loading ? "—" : fmtBRL(receita)} accent="#3C82FF" />
      </div>

      <SectionCard title="Detalhamento por Forma de Pagamento" description="Como os motoristas assinantes pagam suas mensalidades.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(Object.keys(FORMA_LABEL) as SubscriptionPaymentMethod[]).map((f) => (
            <div key={f} className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2.5 text-center">
              <p className="text-xs text-neutral-400">{FORMA_LABEL[f]}</p>
              <p className="mt-1 text-xl font-bold text-white">{detalhamento.contagem[f]}</p>
            </div>
          ))}
        </div>
        {detalhamento.contagem.PARCELADO > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {[1, 2, 3, 4].map((p) => (
              <span key={p} className="rounded-full border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs text-neutral-300">{p}x: {detalhamento.porParcelas[p] ?? 0}</span>
            ))}
          </div>
        )}
      </SectionCard>

      <div className="flex items-center gap-2">
        <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
        <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
          <option value="TODOS">Todos</option>
          <option value="ATIVO">Ativo</option>
          <option value="INATIVO">Pendente</option>
          <option value="EXPIRADO">Vencido</option>
          <option value="CANCELADO">Cancelado</option>
        </select>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950 shadow-[0_16px_40px_-28px_#3C82FF55]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3">Plano</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Parcelas</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Vencimento</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando assinaturas...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma assinatura encontrada.</td></tr>
            ) : pageItems.map((a) => (
              <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-white">{a.motoristaNome}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{a.planoNome}</td>
                <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(Number(a.planoValor))}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{a.paymentMethod === "PARCELADO" ? `${a.installments}x` : "1x"}</td>
                <td className="px-4 py-2.5 align-middle"><AssinaturaStatusBadge status={a.status} /></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{a.expiresAt ? fmtDate(a.expiresAt) : "Sem vencimento"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && filtradas.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtradas.length} assinaturas</span>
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

export default Assinaturas;
