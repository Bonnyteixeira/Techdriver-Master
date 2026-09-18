import React, { useEffect, useState } from "react";
import { Activity, CalendarClock, CloudSun, Flame, Hexagon, MapPinned, TrendingDown, Users2 } from "lucide-react";
import { useAuth } from "../../../../contexts/AuthContext";
import { urbanIntelligenceService, DashboardUrbano as DashboardUrbanoData } from "../../../../services/urban-intelligence.service";
import { CiuPageHeader, CiuTopNav, SectionCard, StatTile } from "../../components/shared";
import { TableCard } from "../../../../components/ui/panel";

const DashboardUrbano: React.FC = () => {
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;
  const [data, setData] = useState<DashboardUrbanoData | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    setCarregando(true);
    urbanIntelligenceService.getDashboard(tenantId)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setCarregando(false));
  }, [tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CiuPageHeader title="Central Urbana" subtitle="Visão geral da cidade — mobilidade, eventos, zonas e demanda em um só lugar." />
      <CiuTopNav />

      {carregando && <p className="text-sm text-neutral-500">Carregando indicadores...</p>}

      {!carregando && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile icon={<Activity size={18} />} label="Corridas em Andamento" value={Math.max(data.fluxoAtual.corridasEmAndamento, 0)} />
            <StatTile icon={<CalendarClock size={18} />} label="Eventos Ativos" value={data.eventosAtivos} accent="#F59E0B" />
            <StatTile icon={<Hexagon size={18} />} label="Zonas Urbanas" value={data.zonasCadastradas} accent="#00C896" />
            <StatTile icon={<MapPinned size={18} />} label="Pontos Estratégicos" value={data.pontosEstrategicos} accent="#E879F9" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile icon={<Users2 size={18} />} label="Corridas no Período" value={data.demanda.totalCorridas} />
            <StatTile icon={<TrendingDown size={18} />} label="Taxa de Cancelamento" value={`${data.demanda.taxaCancelamento}%`} accent="#EF4444" />
            <StatTile icon={<Flame size={18} />} label="Áreas Operacionais" value={data.areasOperacionaisCadastradas} accent="#FB923C" />
            <StatTile icon={<CloudSun size={18} />} label="Clima" value={data.climaOperacional ? `${data.climaOperacional.temperaturaC}°C` : "—"} accent="#38BDF8" />
          </div>

          {data.climaOperacional && (
            <SectionCard title="Clima Operacional" description={`Atualizado às ${new Date(data.climaOperacional.atualizadoEm).toLocaleTimeString("pt-BR")}`} accent="#38BDF8">
              <div className="flex flex-wrap items-center gap-6 text-sm text-neutral-300">
                <span className="text-3xl font-bold text-white">{data.climaOperacional.temperaturaC}°C</span>
                <span>{data.climaOperacional.descricao}</span>
                <span>Vento: {data.climaOperacional.ventoKmh} km/h</span>
                <span>Umidade: {data.climaOperacional.umidade}%</span>
                {data.climaOperacional.chuvaProvavel && <span className="text-sky-400">Chuva provável</span>}
              </div>
            </SectionCard>
          )}

          <SectionCard title="Áreas Mais Movimentadas" description="Top 5 franquias por volume de corridas no período (mesma agregação do Mapa de Calor)." accent>
            {data.areasMovimentadas.length === 0 ? (
              <p className="text-sm text-neutral-500">Sem corridas suficientes no período para calcular.</p>
            ) : (
              <TableCard className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                    <tr>
                      <th className="px-4 py-3">Franquia</th>
                      <th className="px-4 py-3">Corridas</th>
                      <th className="px-4 py-3">Finalizadas</th>
                      <th className="px-4 py-3">Canceladas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.areasMovimentadas.map((f: any) => (
                      <tr key={f.tenantId} className="border-b border-neutral-800 last:border-0">
                        <td className="px-4 py-2.5 font-semibold text-white">{f.nome}</td>
                        <td className="px-4 py-2.5 text-neutral-300">{f.corridas}</td>
                        <td className="px-4 py-2.5 text-neutral-300">{f.finalizadas}</td>
                        <td className="px-4 py-2.5 text-neutral-300">{f.canceladas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableCard>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
};

export default DashboardUrbano;
