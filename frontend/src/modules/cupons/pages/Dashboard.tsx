import React, { useEffect, useMemo, useState } from "react";
import {
  Megaphone, CheckCircle2, XCircle, Ticket, TicketX, PiggyBank, Wallet, UserPlus, RotateCcw, DollarSign, TrendingUp, Sparkles,
} from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { listarCupons, Cupom } from "../../../services/cupons.service";
import { listarPassageiros, Passageiro } from "../../../services/passageiros.service";
import { listarCorridas, Corrida } from "../../../services/corridas.service";
import {
  calendarioService, campanhasService, Campanha, cashbackService, Cashback, EventoCalendario,
} from "../../../services/marketing-mock.service";
import { analisarMarketing } from "../engine/rules";
import { RecomendacaoMarketing } from "../engine/types";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";
import { fmtBRL } from "../../../lib/utils";
import { MarketingPageHeader, MarketingTopNav, SectionCard, StatTile } from "../components/shared";

function isEsteMes(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth();
}

const PRIORIDADE_COR: Record<RecomendacaoMarketing["prioridade"], string> = {
  ALTA: "text-red-300 bg-red-500/10 border-red-800/40",
  MEDIA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  BAIXA: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
};

const MarketingDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [campanhas, setCampanhas] = useState<Campanha[]>([]);
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [cashbacks, setCashbacks] = useState<Cashback[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [eventosCalendario, setEventosCalendario] = useState<EventoCalendario[]>([]);
  const [cidadeFiltro, setCidadeFiltro] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      campanhasService.list(rede.tenantId),
      listarCupons({ tenantId: rede.tenantId, limit: 200 }),
      cashbackService.list(rede.tenantId),
      listarPassageiros({ tenantId: rede.tenantId, limit: 500 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      calendarioService.list(rede.tenantId),
    ]).then(([camp, cup, cb, pax, cor, evt]) => {
      setCampanhas(camp); setCupons(cup.data); setCashbacks(cb); setPassageiros(pax.data); setCorridas(cor.data); setEventosCalendario(evt);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const cidades = useMemo(() => Array.from(new Set(passageiros.map((p) => p.city).filter(Boolean))).sort() as string[], [passageiros]);

  const campanhasAtivas = campanhas.filter((c) => c.status === "ATIVA").length;
  const campanhasEncerradas = campanhas.filter((c) => c.status === "ENCERRADA").length;
  const cuponsUtilizados = cupons.reduce((acc, c) => acc + c.totalUsado, 0);
  const cuponsExpirados = cupons.filter((c) => c.status === "EXPIRADO").length;
  const cashbackGerado = cashbacks.reduce((acc, c) => acc + c.valorGerado, 0);
  const cashbackUtilizado = cashbacks.reduce((acc, c) => acc + c.valorUtilizado, 0);
  const novosPassageiros = passageiros.filter((p) => isEsteMes(p.createdAt)).length;

  const usuariosReativados = useMemo(() => {
    const porPassageiro = new Map<string, number[]>();
    corridas.forEach((c) => {
      if (c.status !== "FINALIZADA") return;
      const lista = porPassageiro.get(c.passageiroId) ?? [];
      lista.push(new Date(c.createdAt).getTime());
      porPassageiro.set(c.passageiroId, lista);
    });
    let reativados = 0;
    porPassageiro.forEach((datas) => {
      datas.sort((a, b) => a - b);
      for (let i = 1; i < datas.length; i++) {
        if (datas[i] - datas[i - 1] > 30 * 24 * 3600 * 1000) { reativados++; break; }
      }
    });
    return reativados;
  }, [corridas]);

  const receitaGerada = campanhas.reduce((acc, c) => acc + c.receitaGerada, 0);
  const totalConversoes = campanhas.reduce((acc, c) => acc + c.conversoes, 0);
  const taxaConversao = novosPassageiros > 0 ? Math.min(100, (totalConversoes / novosPassageiros) * 100) : 0;

  const recomendacoes = useMemo(
    () => analisarMarketing({ campanhas, corridas, passageiros, eventosCalendario }),
    [campanhas, corridas, passageiros, eventosCalendario]
  );

  const graficoCampanhasPeriodo: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    campanhas.forEach((c) => {
      const chave = new Date(c.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).slice(-12);
  }, [campanhas]);

  const graficoConversaoCampanha: BarDatum[] = useMemo(
    () => campanhas.filter((c) => c.conversoes > 0).map((c) => ({ label: c.nome, value: c.conversoes, color: "#00C896" })).sort((a, b) => b.value - a.value).slice(0, 8),
    [campanhas]
  );

  const graficoReceitaCampanha: BarDatum[] = useMemo(
    () => campanhas.filter((c) => c.receitaGerada > 0).map((c) => ({ label: c.nome, value: c.receitaGerada, color: "#A855F7" })).sort((a, b) => b.value - a.value).slice(0, 8),
    [campanhas]
  );

  const graficoUtilizacaoCupons: BarDatum[] = useMemo(
    () => cupons.filter((c) => c.totalUsado > 0).map((c) => ({ label: c.codigo, value: c.totalUsado, color: "#0055FF" })).sort((a, b) => b.value - a.value).slice(0, 8),
    [cupons]
  );

  const graficoCashbackUtilizado: BarDatum[] = useMemo(
    () => cashbacks.filter((c) => c.valorUtilizado > 0).map((c) => ({ label: c.nome, value: c.valorUtilizado, color: "#F59E0B" })),
    [cashbacks]
  );

  const graficoNovosUsuarios: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    passageiros.forEach((p) => {
      const chave = new Date(p.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#22C55E" })).slice(-12);
  }, [passageiros]);

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader title="Dashboard" subtitle="Painel executivo de Marketing & Promoções da rede." />
      <MarketingTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Cidade</label>
          <select value={cidadeFiltro} onChange={(e) => setCidadeFiltro(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<Megaphone size={18} />} label="Campanhas Ativas" value={loading ? "—" : campanhasAtivas} accent="text-[#3C82FF]" />
        <StatTile icon={<XCircle size={18} />} label="Campanhas Encerradas" value={loading ? "—" : campanhasEncerradas} accent="text-neutral-300" />
        <StatTile icon={<Ticket size={18} />} label="Cupons Utilizados" value={loading ? "—" : cuponsUtilizados} accent="text-emerald-400" />
        <StatTile icon={<TicketX size={18} />} label="Cupons Expirados" value={loading ? "—" : cuponsExpirados} accent="text-red-400" />
        <StatTile icon={<PiggyBank size={18} />} label="Cashback Gerado" value={loading ? "—" : fmtBRL(cashbackGerado)} accent="text-amber-400" />
        <StatTile icon={<Wallet size={18} />} label="Cashback Utilizado" value={loading ? "—" : fmtBRL(cashbackUtilizado)} accent="text-amber-400" />
        <StatTile icon={<UserPlus size={18} />} label="Novos Passageiros" value={loading ? "—" : novosPassageiros} accent="text-emerald-400" />
        <StatTile icon={<RotateCcw size={18} />} label="Usuários Reativados" value={loading ? "—" : usuariosReativados} accent="text-purple-400" />
        <StatTile icon={<DollarSign size={18} />} label="Receita Gerada" value={loading ? "—" : fmtBRL(receitaGerada)} accent="text-emerald-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Taxa de Conversão" value={loading ? "—" : `${taxaConversao.toFixed(1)}%`} accent="text-[#3C82FF]" />
      </div>

      {recomendacoes.length > 0 && (
        <SectionCard title="Inteligência de Marketing" description="Recomendações geradas automaticamente a partir dos dados do módulo (motor analítico — sem chatbot).">
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {recomendacoes.slice(0, 9).map((r) => (
              <div key={r.id} className={`rounded-lg border p-3 ${PRIORIDADE_COR[r.prioridade]}`}>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
                  <Sparkles size={12} /> {r.prioridade}
                </div>
                <p className="mt-1 text-sm font-semibold text-white">{r.titulo}</p>
                <p className="mt-0.5 text-xs text-neutral-300">{r.descricao}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Campanhas por Período">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCampanhasPeriodo} formatValue={(v) => `${v} campanhas`} />}</SectionCard>
        <SectionCard title="Conversão por Campanha">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoConversaoCampanha} formatValue={(v) => `${v} conversões`} />}</SectionCard>
        <SectionCard title="Receita por Campanha">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoReceitaCampanha} />}</SectionCard>
        <SectionCard title="Utilização de Cupons">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoUtilizacaoCupons} formatValue={(v) => `${v} usos`} />}</SectionCard>
        <SectionCard title="Cashback Utilizado">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCashbackUtilizado} />}</SectionCard>
        <SectionCard title="Novos Usuários">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoNovosUsuarios} formatValue={(v) => `${v} usuários`} />}</SectionCard>
      </div>
    </div>
  );
};

export default MarketingDashboard;
