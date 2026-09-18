import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, ChevronRight, Circle, Hexagon, MapPin, MapPinned, Plus, ShieldCheck } from "lucide-react";
import { cercasGeograficasService, CercaGeografica } from "../../../services/cercas-geograficas.service";
import { settingsService } from "../../../services/settings.service";
import { useAuth } from "../../../contexts/AuthContext";
import CercasResumoMap from "../components/CercasResumoMap";
import { FullscreenMapContainer } from "../../../components/FullscreenMapContainer";
import { PanelCard, StatTile } from "../../../components/ui/panel";

const ACCENT = "#3C82FF";

const CercasDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [cercas, setCercas] = useState<CercaGeografica[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    setLoading(true);
    cercasGeograficasService.list(tenantId).then(setCercas).finally(() => setLoading(false));
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, [tenantId]);

  const stats = useMemo(() => ({
    total: cercas.length,
    ativas: cercas.filter((c) => c.status === "Ativa").length,
    cidadeInteira: cercas.filter((c) => c.tipoCobertura === "CIDADE_INTEIRA").length,
    personalizadas: cercas.filter((c) => c.tipoCobertura === "PERSONALIZADA").length,
  }), [cercas]);

  const ultimasCercas = useMemo(
    () => [...cercas].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5),
    [cercas]
  );

  return (
    <div className="space-y-6 p-6 text-white">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex max-w-2xl items-start gap-3">
          <span
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
          >
            <Hexagon size={20} />
          </span>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold">Cercas Geográficas</h1>
            <p className="text-sm text-neutral-400">Centro de planejamento territorial e controle geográfico da operação.</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            onClick={() => navigate("/cercas-geograficas/listagem")}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
          >
            <MapPinned size={15} /> Ver Listagem
          </button>
          <button
            onClick={() => navigate("/cercas-geograficas/novo")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"
          >
            <Plus size={16} /> Nova Cerca
          </button>
        </div>
      </div>

      {/* CARDS RESUMO */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile icon={<Hexagon size={16} />} label="Total de Cercas" value={loading ? "—" : stats.total} accent="#3C82FF" />
        <StatTile icon={<ShieldCheck size={16} />} label="Cercas Ativas" value={loading ? "—" : stats.ativas} accent="#00C896" />
        <StatTile icon={<Building2 size={16} />} label="Cidade Inteira" value={loading ? "—" : stats.cidadeInteira} accent="#F59E0B" />
        <StatTile icon={<MapPinned size={16} />} label="Áreas Personalizadas" value={loading ? "—" : stats.personalizadas} accent="#A855F7" />
      </div>

      {/* MAPA RESUMIDO */}
      <PanelCard
        title="Mapa das Cercas Cadastradas"
        description="Cada cerca é exibida com uma cor distinta. Clique em uma área para visualizar os detalhes."
        accent
      >
        <FullscreenMapContainer className="relative h-[420px] overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950">
          <CercasResumoMap apiKey={apiKey} cercas={cercas} />
        </FullscreenMapContainer>
      </PanelCard>

      {/* ÚLTIMAS CERCAS CRIADAS */}
      <PanelCard
        title="Últimas Cercas Criadas"
        description="As cinco cercas mais recentes da operação."
        accent
        actions={
          cercas.length > 0 && (
            <button onClick={() => navigate("/cercas-geograficas/listagem")} className="inline-flex items-center gap-1 text-xs font-semibold text-[#3C82FF] transition hover:text-[#5b9bff]">
              Ver todas <ChevronRight size={13} />
            </button>
          )
        }
      >
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : ultimasCercas.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhuma cerca cadastrada ainda.</p>
        ) : (
          <ul className="space-y-2">
            {ultimasCercas.map((cerca) => {
              const cidadeInteira = cerca.tipoCobertura === "CIDADE_INTEIRA";
              const ativa = cerca.status === "Ativa";
              return (
                <li key={cerca.id}>
                  <button
                    onClick={() => navigate(`/cercas-geograficas/${cerca.id}`)}
                    className="group flex w-full items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700"
                    style={{ boxShadow: "inset 0 0 0 0 transparent" }}
                  >
                    {/* Selo da cerca — na cor dela, com glow */}
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-shadow"
                      style={{ backgroundColor: `${cerca.cor}22`, color: cerca.cor, boxShadow: `0 0 0 1px ${cerca.cor}33` }}
                    >
                      {cidadeInteira ? <Building2 size={18} /> : cerca.tipoDesenho === "POLIGONO" ? <Hexagon size={18} /> : <Circle size={18} />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cerca.cor, boxShadow: `0 0 8px ${cerca.cor}` }} />
                        <span className="truncate text-sm font-semibold text-white">{cerca.nome}</span>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-neutral-500">
                        <MapPin size={11} /> {cerca.cidadeNome}
                        <span className="mx-1 text-neutral-700">·</span>
                        {cidadeInteira ? "Cidade Inteira" : cerca.tipoDesenho === "POLIGONO" ? "Polígono" : "Círculo"}
                      </p>
                    </div>

                    <span
                      className="hidden shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold sm:inline-flex"
                      style={
                        ativa
                          ? { borderColor: "rgba(16,185,129,0.4)", background: "rgba(16,185,129,0.12)", color: "#6ee7b7" }
                          : { borderColor: "rgba(245,158,11,0.4)", background: "rgba(245,158,11,0.12)", color: "#fcd34d" }
                      }
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: ativa ? "#10b981" : "#f59e0b" }} />
                      {ativa ? "Ativa" : "Inativa"}
                    </span>

                    <span className="hidden shrink-0 text-xs tabular-nums text-neutral-500 md:block">
                      {new Date(cerca.createdAt).toLocaleDateString("pt-BR")}
                    </span>

                    <ChevronRight size={16} className="shrink-0 text-neutral-600 transition-colors group-hover:text-neutral-300" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </PanelCard>
    </div>
  );
};

export default CercasDashboard;
