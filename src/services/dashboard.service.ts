import api from "./api";
import { estatisticasMotoristas, type MotoristasStats } from "./motoristas.service";
import { estatisticasPassageiros, type PassageirosStats } from "./passageiros.service";
import { estatisticasCidades } from "./cities.service";

export interface DashboardKPIs {
  motoristas: MotoristasStats;
  passageiros: PassageirosStats;
  cidades: {
    total: number;
    ativas: number;
    proprias: number;
    franquias: number;
    whiteLabels: number;
  };
  notificacoes: {
    unread: number;
  };
}

export async function carregarKPIsDashboard(): Promise<DashboardKPIs> {
  const [motoristas, passageiros, cidadesRaw, notifData] = await Promise.allSettled([
    estatisticasMotoristas(),
    estatisticasPassageiros(),
    estatisticasCidades(),
    api.get("/notifications?limit=1"),
  ]);

  const motStats: MotoristasStats =
    motoristas.status === "fulfilled"
      ? motoristas.value
      : { total: 0, ativos: 0, pendentes: 0, suspensos: 0 };

  const passStats: PassageirosStats =
    passageiros.status === "fulfilled"
      ? passageiros.value
      : { total: 0, ativos: 0, inativos: 0, bloqueados: 0 };

  const cidades =
    cidadesRaw.status === "fulfilled"
      ? (cidadesRaw.value as any)
      : { total: 0, ativas: 0, proprias: 0, franquias: 0, whiteLabels: 0 };

  const unread =
    notifData.status === "fulfilled"
      ? (notifData.value.data?.meta?.unread ?? 0)
      : 0;

  return {
    motoristas: motStats,
    passageiros: passStats,
    cidades,
    notificacoes: { unread },
  };
}
