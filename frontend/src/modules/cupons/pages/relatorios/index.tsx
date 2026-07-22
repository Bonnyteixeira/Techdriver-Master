import React, { useEffect, useMemo, useState } from "react";
import { Download, Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail } from "../../../../lib/reportShare";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { listarTenants, Tenant } from "../../../../services/tenants.service";
import { listarCupons, Cupom } from "../../../../services/cupons.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import { campanhasService, Campanha, cashbackService, Cashback, TIPOS_CAMPANHA } from "../../../../services/marketing-mock.service";
import MiniBarChart, { BarDatum } from "../../../financeiro/components/MiniBarChart";
import { fmtBRL } from "../../../../lib/utils";
import { exportarCsv, MarketingPageHeader, MarketingTopNav, SectionCard, StatTile } from "../../components/shared";

function isEsteMes(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth();
}

const RelatoriosPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [campanhas, setCampanhas] = useState<Campanha[]>([]);
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [cashbacks, setCashbacks] = useState<Cashback[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      campanhasService.list(rede.tenantId), listarCupons({ tenantId: rede.tenantId, limit: 200 }),
      cashbackService.list(rede.tenantId), listarPassageiros({ tenantId: rede.tenantId, limit: 500 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }), rede.isMaster ? listarTenants() : Promise.resolve([]),
    ]).then(([camp, cup, cb, pax, cor, tn]) => {
      setCampanhas(camp); setCupons(cup.data); setCashbacks(cb); setPassageiros(pax.data); setCorridas(cor.data); setTenants(tn);
    }).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  const graficoCampanhasTipo: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    campanhas.forEach((c) => contagem.set(c.tipo, (contagem.get(c.tipo) ?? 0) + 1));
    return TIPOS_CAMPANHA.filter((t) => contagem.has(t.value)).map((t) => ({ label: t.label, value: contagem.get(t.value) ?? 0, color: "#0055FF" }));
  }, [campanhas]);

  const graficoConversao: BarDatum[] = useMemo(
    () => campanhas.filter((c) => c.conversoes > 0).map((c) => ({ label: c.nome, value: c.conversoes, color: "#00C896" })).sort((a, b) => b.value - a.value).slice(0, 8),
    [campanhas]
  );

  const aquisicao = campanhas.filter((c) => c.tipo === "AQUISICAO").reduce((acc, c) => acc + c.conversoes, 0);
  const retencao = campanhas.filter((c) => c.tipo === "RETENCAO").reduce((acc, c) => acc + c.conversoes, 0);
  const reativacao = campanhas.filter((c) => c.tipo === "REATIVACAO").reduce((acc, c) => acc + c.conversoes, 0);

  const receitaGerada = campanhas.reduce((acc, c) => acc + c.receitaGerada, 0);
  const impactoDescontos = useMemo(() => cupons.filter((c) => c.tipoDesconto === "VALOR_FIXO").reduce((acc, c) => acc + c.valorDesconto * c.totalUsado, 0), [cupons]);
  const cashbackUtilizado = cashbacks.reduce((acc, c) => acc + c.valorUtilizado, 0);
  const roi = (impactoDescontos + cashbackUtilizado) > 0 ? receitaGerada / (impactoDescontos + cashbackUtilizado) : null;

  const novosUsuarios = passageiros.filter((p) => isEsteMes(p.createdAt)).length;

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

  const participacaoFranquias = useMemo(() => {
    if (!rede.isMaster) return [];
    const nomePorTenant = new Map(tenants.map((t) => [t.id, t.name]));
    const contagem = new Map<string, number>();
    campanhas.forEach((c) => contagem.set(c.tenantId, (contagem.get(c.tenantId) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([tid, total]) => ({ nome: nomePorTenant.get(tid) ?? tid, total })).sort((a, b) => b.total - a.total);
  }, [campanhas, tenants, rede.isMaster]);

  const exportar = () => {
    const header = ["Franquia", "Campanhas"];
    const rows = participacaoFranquias.map((f) => [f.nome, f.total]);
    exportarCsv("relatorio-marketing-franquias", header, rows);
  };

  const compartilharEmail = () => {
    const corpo = [
      "Relatórios — Marketing & Promoções",
      `Gerado em ${new Date().toLocaleString("pt-BR")}`,
      "",
      `Campanhas: ${campanhas.length}`,
      `Aquisição: ${aquisicao}`,
      `Retenção: ${retencao}`,
      `Reativação: ${reativacao}`,
      `Receita Gerada: ${fmtBRL(receitaGerada)}`,
      `Impacto dos Descontos: ${fmtBRL(impactoDescontos)}`,
      `Cashback Utilizado: ${fmtBRL(cashbackUtilizado)}`,
      `ROI das Campanhas: ${roi != null ? `${roi.toFixed(2)}x` : "—"}`,
      `Novos Usuários: ${novosUsuarios}`,
      `Usuários Reativados: ${usuariosReativados}`,
    ].join("\n");
    compartilharRelatorioPorEmail("Relatórios — Marketing & Promoções", corpo);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Relatórios"
        subtitle="Indicadores consolidados de marketing, financeiro e operação da rede."
        actions={(
          <>
            {rede.isMaster && <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
            <button onClick={imprimirRelatorio} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Printer size={15} /> Imprimir</button>
            <button onClick={compartilharEmail} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Mail size={15} /> Compartilhar por E-mail</button>
          </>
        )}
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Marketing</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile icon={<span />} label="Campanhas" value={loading ? "—" : campanhas.length} accent="text-[#3C82FF]" />
        <StatTile icon={<span />} label="Aquisição" value={loading ? "—" : aquisicao} accent="text-emerald-400" />
        <StatTile icon={<span />} label="Retenção" value={loading ? "—" : retencao} accent="text-purple-400" />
        <StatTile icon={<span />} label="Reativação" value={loading ? "—" : reativacao} accent="text-amber-400" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Campanhas por Tipo">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCampanhasTipo} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Conversão por Campanha">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoConversao} formatValue={(v) => `${v} conversões`} />}</SectionCard>
      </div>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Financeiro</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<span />} label="Receita Gerada" value={loading ? "—" : fmtBRL(receitaGerada)} accent="text-emerald-400" />
        <StatTile icon={<span />} label="Impacto dos Descontos" value={loading ? "—" : fmtBRL(impactoDescontos)} accent="text-red-400" />
        <StatTile icon={<span />} label="Cashback Utilizado" value={loading ? "—" : fmtBRL(cashbackUtilizado)} accent="text-amber-400" />
        <StatTile icon={<span />} label="ROI das Campanhas" value={loading ? "—" : roi != null ? `${roi.toFixed(2)}x` : "—"} accent="text-[#3C82FF]" />
      </div>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Operacional</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile icon={<span />} label="Novos Usuários" value={loading ? "—" : novosUsuarios} accent="text-emerald-400" />
        <StatTile icon={<span />} label="Usuários Reativados" value={loading ? "—" : usuariosReativados} accent="text-purple-400" />
        {rede.isMaster && <StatTile icon={<span />} label="Franquias com Campanhas" value={loading ? "—" : participacaoFranquias.length} accent="text-[#3C82FF]" />}
      </div>

      {rede.isMaster && (
        <SectionCard title="Participação das Franquias" description="Número de campanhas criadas por franquia.">
          <div className="space-y-1.5">
            {participacaoFranquias.slice(0, 10).map((f, idx) => (
              <div key={f.nome} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
                <span className="text-neutral-300">{idx + 1}. {f.nome}</span>
                <span className="font-semibold text-white">{f.total} campanha(s)</span>
              </div>
            ))}
            {participacaoFranquias.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
          </div>
        </SectionCard>
      )}
    </div>
  );
};

export default RelatoriosPage;
