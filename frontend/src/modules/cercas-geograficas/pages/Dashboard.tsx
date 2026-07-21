import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Hexagon, MapPinned, Plus, ShieldCheck } from "lucide-react";
import { cercasGeograficasService, CercaGeografica } from "../../../services/cercas-geograficas.service";
import { settingsService } from "../../../services/settings.service";
import { useAuth } from "../../../contexts/AuthContext";
import CercasResumoMap from "../components/CercasResumoMap";
import { FullscreenMapContainer } from "../../../components/FullscreenMapContainer";

const StatCard = ({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: React.ReactNode; accent: string }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 shadow-md">
    <div className="flex items-center gap-2 text-neutral-500">
      <span className={accent}>{icon}</span>
      <p className="text-xs uppercase tracking-[0.2em]">{label}</p>
    </div>
    <p className="mt-1 text-2xl font-bold text-white">{value}</p>
  </div>
);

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
        <div className="max-w-2xl space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Hexagon size={22} className="text-[#0055FF]" /> Cercas Geográficas</h1>
          <p className="mt-1 text-sm text-neutral-400">Centro de planejamento territorial e controle geográfico da operação.</p>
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
        <StatCard icon={<Hexagon size={16} />} label="Total de Cercas" value={loading ? "—" : stats.total} accent="text-[#0055FF]" />
        <StatCard icon={<ShieldCheck size={16} />} label="Cercas Ativas" value={loading ? "—" : stats.ativas} accent="text-emerald-400" />
        <StatCard icon={<Building2 size={16} />} label="Cidade Inteira" value={loading ? "—" : stats.cidadeInteira} accent="text-amber-400" />
        <StatCard icon={<MapPinned size={16} />} label="Áreas Personalizadas" value={loading ? "—" : stats.personalizadas} accent="text-purple-400" />
      </div>

      {/* MAPA RESUMIDO */}
      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="text-lg font-semibold text-white">Mapa das Cercas Cadastradas</h2>
        <p className="mt-1 text-sm text-neutral-400">Cada cerca é exibida com uma cor distinta. Clique em uma área para visualizar os detalhes.</p>
        <FullscreenMapContainer className="relative mt-4 h-[420px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          <CercasResumoMap apiKey={apiKey} cercas={cercas} />
        </FullscreenMapContainer>
      </div>

      {/* ÚLTIMAS CERCAS CRIADAS */}
      <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900">
        <div className="border-b border-neutral-800 px-4 py-3">
          <h2 className="text-lg font-semibold text-white">Últimas Cercas Criadas</h2>
        </div>
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-950 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-5 py-3">Nome</th>
              <th className="px-5 py-3">Tipo</th>
              <th className="px-5 py-3">Cidade</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Data Cadastro</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-5 py-8 text-center text-neutral-500">Carregando...</td></tr>
            ) : ultimasCercas.length === 0 ? (
              <tr><td colSpan={5} className="px-5 py-8 text-center text-neutral-400">Nenhuma cerca cadastrada ainda.</td></tr>
            ) : (
              ultimasCercas.map((cerca) => (
                <tr key={cerca.id} className="cursor-pointer border-b border-neutral-800 transition hover:bg-neutral-950/60" onClick={() => navigate(`/cercas-geograficas/${cerca.id}`)}>
                  <td className="px-5 py-2.5 align-middle">
                    <div className="flex items-center gap-2.5">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: cerca.cor }} />
                      <span className="font-semibold text-white">{cerca.nome}</span>
                    </div>
                  </td>
                  <td className="px-5 py-2.5 align-middle text-neutral-300">{cerca.tipoCobertura === "CIDADE_INTEIRA" ? "Cidade Inteira" : "Personalizada"}</td>
                  <td className="px-5 py-2.5 align-middle text-neutral-300">{cerca.cidadeNome}</td>
                  <td className="px-5 py-2.5 align-middle">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${cerca.status === "Ativa" ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
                      {cerca.status === "Ativa" ? "Ativa" : "Inativa"}
                    </span>
                  </td>
                  <td className="px-5 py-2.5 align-middle text-neutral-400">{new Date(cerca.createdAt).toLocaleDateString("pt-BR")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CercasDashboard;
