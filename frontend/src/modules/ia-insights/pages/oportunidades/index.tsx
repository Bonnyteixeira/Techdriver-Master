import React, { useMemo } from "react";
import { Rocket } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, OportunidadeCard, EmptyState, ErroColetaState } from "../../components/shared";
import {
  useOperacionalInsights, useComercialInsights, useMotoristasInsights,
} from "../../engine/hooks";
import { combinarAnalises } from "../../engine/rules";
import { GrupoOportunidade } from "../../engine/types";
import { fmtNum } from "../../../../lib/utils";

const GRUPOS: GrupoOportunidade[] = ["Expansão", "Operação", "Motoristas"];

const Oportunidades: React.FC = () => {
  const rede = useRedeVisao();

  const operacional = useOperacionalInsights(rede.tenantId);
  const comercial = useComercialInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const motoristas = useMotoristasInsights(rede.tenantId);
  const loading = operacional.loading || comercial.loading || motoristas.loading;
  const algumErro = operacional.erro || comercial.erro || motoristas.erro;

  const analise = useMemo(
    () => combinarAnalises(operacional.analise, comercial.analise, motoristas.analise),
    [operacional.analise, comercial.analise, motoristas.analise],
  );

  const porGrupo = useMemo(() => {
    const mapa = new Map<GrupoOportunidade, typeof analise.oportunidades>();
    GRUPOS.forEach((g) => mapa.set(g, []));
    analise.oportunidades.forEach((o) => mapa.get(o.grupo)?.push(o));
    return mapa;
  }, [analise.oportunidades]);

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Oportunidades" subtitle="Potenciais ganhos identificados automaticamente a partir dos dados da rede." />
      <IaTopNav />
      <RedeVisaoBar />
      {algumErro && <ErroColetaState />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {GRUPOS.map((g) => (
          <StatTile key={g} icon={<Rocket size={18} />} label={g} value={loading ? "—" : fmtNum(porGrupo.get(g)?.length ?? 0)} accent="text-[#3C82FF]" />
        ))}
      </div>

      {GRUPOS.map((g) => {
        const itens = porGrupo.get(g) ?? [];
        if (!loading && itens.length === 0) return null;
        return (
          <SectionCard key={g} title={g}>
            {loading ? <EmptyState label="Processando..." /> : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {itens.map((o) => <OportunidadeCard key={o.id} oportunidade={o} />)}
              </div>
            )}
          </SectionCard>
        );
      })}

      {!loading && analise.oportunidades.length === 0 && (
        <SectionCard title="Oportunidades">
          <EmptyState label="Nenhuma oportunidade identificada no momento — a operação está estável." />
        </SectionCard>
      )}
    </div>
  );
};

export default Oportunidades;
