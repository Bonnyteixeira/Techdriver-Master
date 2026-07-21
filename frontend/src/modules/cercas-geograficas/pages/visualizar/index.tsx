import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Edit3 } from "lucide-react";
import { cercasGeograficasService, CercaGeografica } from "../../../../services/cercas-geograficas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import { settingsService } from "../../../../services/settings.service";
import { useAuth } from "../../../../contexts/AuthContext";
import CercaMapEditor from "../../components/CercaMapEditor";
import { FullscreenMapContainer } from "../../../../components/FullscreenMapContainer";

const InfoCard = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
    <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">{label}</p>
    <p className="mt-1.5 text-sm text-neutral-200">{value}</p>
  </div>
);

const SectionCard = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
    <h2 className="text-lg font-semibold text-white">{title}</h2>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">{children}</div>
  </div>
);

const VisualizarCerca: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [cerca, setCerca] = useState<CercaGeografica | null>(null);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    cercasGeograficasService.get(id).then(setCerca).finally(() => setLoading(false));
    serviceCategoriesService.list(user?.tenantId ?? undefined, true).then(setCategorias).catch(() => setCategorias([]));
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, [id, user?.tenantId]);

  if (loading) return <div className="p-6 text-white">Carregando cerca...</div>;
  if (!cerca) return <div className="p-6 text-white">Cerca geográfica não encontrada.</div>;

  const cobertura = cerca.tipoCobertura === "CIDADE_INTEIRA" ? "Cidade Inteira" : cerca.tipoDesenho === "POLIGONO" ? "Polígono" : "Círculo";
  const nomesCategorias = cerca.categoriasTodas
    ? "Todas as Categorias"
    : categorias.filter((c) => cerca.categoriasIds.includes(c.id)).map((c) => c.name).join(", ") || "Nenhuma categoria selecionada";

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 text-white">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Visualizar Cerca</h1>
          <p className="mt-1 text-sm text-neutral-400">Dados completos, cobertura e regras operacionais desta cerca.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm text-neutral-200 transition hover:bg-neutral-800">
            <ArrowLeft size={15} /> Voltar
          </button>
          <button type="button" onClick={() => navigate(`/cercas-geograficas/${cerca.id}/editar`)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <Edit3 size={15} /> Editar
          </button>
        </div>
      </div>

      {/* INFORMAÇÕES */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Cerca Geográfica</p>
            <h2 className="mt-1.5 text-xl font-semibold text-white">{cerca.nome}</h2>
            <p className="mt-1.5 text-sm text-neutral-400">{cerca.descricao || "Sem descrição."}</p>
          </div>
          <div
            className="rounded-lg border px-3.5 py-2.5 text-sm"
            style={{ borderColor: cerca.status === "Ativa" ? "rgba(16,185,129,0.3)" : "rgba(245,158,11,0.3)" }}
          >
            <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</p>
            <p className={`mt-1 font-semibold ${cerca.status === "Ativa" ? "text-emerald-300" : "text-amber-300"}`}>{cerca.status === "Ativa" ? "Ativa" : "Inativa"}</p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <InfoCard label="Cidade" value={cerca.cidadeNome} />
          <InfoCard label="Cobertura" value={cobertura} />
          <InfoCard label="Área Coberta" value={cerca.tipoCobertura === "CIDADE_INTEIRA" ? "Território municipal" : `${cerca.areaKm2.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km²`} />
        </div>
      </div>

      {/* MAPA */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="text-lg font-semibold text-white">Mapa</h2>
        <FullscreenMapContainer className="relative mt-4 h-[420px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          <CercaMapEditor
            apiKey={apiKey}
            center={cerca.centro}
            zoom={cerca.tipoCobertura === "CIDADE_INTEIRA" ? 12 : 13}
            modoCidadeInteira={cerca.tipoCobertura === "CIDADE_INTEIRA"}
            tipoDesenho={cerca.tipoDesenho}
            poligono={cerca.poligono}
            circuloCentro={cerca.circuloCentro}
            circuloRaioMetros={cerca.circuloRaioMetros}
            cor={cerca.cor}
            transparencia={cerca.transparencia}
            readOnly
          />
        </FullscreenMapContainer>
      </div>

      {/* CATEGORIAS */}
      <SectionCard title="Categorias Aplicadas">
        <InfoCard label="Categorias" value={nomesCategorias} />
      </SectionCard>

      {/* REGRAS OPERACIONAIS */}
      <SectionCard title="Regras Operacionais">
        <InfoCard label="Permitir Embarque" value={cerca.regras.permitirEmbarque ? "Sim" : "Não"} />
        <InfoCard label="Permitir Desembarque" value={cerca.regras.permitirDesembarque ? "Sim" : "Não"} />
        <InfoCard label="Permitir Início de Corrida" value={cerca.regras.permitirInicioCorrida ? "Sim" : "Não"} />
        <InfoCard label="Permitir Finalização de Corrida" value={cerca.regras.permitirFinalizacaoCorrida ? "Sim" : "Não"} />
      </SectionCard>
    </div>
  );
};

export default VisualizarCerca;
