import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, ImageOff } from 'lucide-react';
import { serviceCategoriesService, ServiceCategory } from '../../../../services/service-categories.service';

const formatPrice = (value: number) => `R$ ${value.toFixed(2)}`;

const InfoCard = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
    <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">{label}</p>
    <p className="mt-1.5 text-sm text-neutral-200">{value}</p>
  </div>
);

const SectionCard = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
    <h2 className="text-lg font-semibold text-white">{title}</h2>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">{children}</div>
  </div>
);

const VisualizarCategoria: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [category, setCategory] = useState<ServiceCategory | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      setLoading(true);
      const item = await serviceCategoriesService.get(id).catch(() => null);
      setCategory(item);
      setLoading(false);
    };
    void load();
  }, [id]);

  if (loading) {
    return <div className="p-6 text-white">Carregando categoria...</div>;
  }

  if (!category) {
    return <div className="p-6 text-white">Categoria não encontrada.</div>;
  }

  return (
    <div className="p-6 space-y-5 text-white max-w-4xl mx-auto">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Visualizar Categoria</h1>
          <p className="text-neutral-400 text-sm mt-1">Dados completos e regras operacionais desta categoria.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm text-neutral-200 hover:bg-neutral-800 transition inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={15} /> Voltar
          </button>
          <button
            type="button"
            onClick={() => navigate(`/categorias/${category.id}/editar`)}
            className="rounded-lg bg-[#0055FF] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition inline-flex items-center gap-1.5"
          >
            <Edit3 size={15} /> Editar
          </button>
        </div>
      </div>

      {/* INFORMAÇÕES */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</p>
            <h2 className="mt-1.5 text-xl font-semibold text-white">{category.name}</h2>
            <p className="mt-1.5 text-sm text-neutral-400">{category.description}</p>
          </div>
          <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
            <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</p>
            <p className={`mt-1 font-semibold ${category.active ? 'text-emerald-300' : 'text-amber-300'}`}>
              {category.active ? 'Ativa' : 'Inativa'}
            </p>
          </div>
        </div>

        <div className="grid gap-3 mt-4 sm:grid-cols-3">
          <InfoCard label="Tipo de veículo" value={category.vehicleType ?? 'Carro'} />
          <InfoCard label="Criada em" value={new Date(category.createdAt).toLocaleDateString('pt-BR')} />
          <InfoCard label="Atualizada em" value={new Date(category.updatedAt).toLocaleDateString('pt-BR')} />
        </div>
      </div>

      {/* IMAGEM */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
        <h2 className="text-lg font-semibold text-white">Imagem da Categoria</h2>
        <div className="mt-4 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          {category.imageUrl ? (
            <img src={category.imageUrl} alt={category.name} className="h-48 w-full object-cover" />
          ) : (
            <div className="flex h-40 flex-col items-center justify-center gap-2 text-neutral-500">
              <ImageOff size={24} />
              <span className="text-sm">Sem imagem cadastrada</span>
            </div>
          )}
        </div>
      </div>

      {/* PRECIFICAÇÃO */}
      <SectionCard title="Precificação">
        <InfoCard label="Preço base" value={formatPrice(category.baseFare)} />
        <InfoCard label="Preço por KM" value={formatPrice(category.pricePerKm)} />
        <InfoCard label="Preço por minuto" value={formatPrice(category.pricePerMinute)} />
        <InfoCard label="Preço mínimo" value={formatPrice(category.minimumFare)} />
        <InfoCard label="Distância inclusa" value={`${category.includedDistanceKm ?? 0} km`} />
        <InfoCard label="Tempo incluso" value={`${category.includedTimeMinutes ?? 0} minutos`} />
      </SectionCard>

      {/* ESPERA */}
      <SectionCard title="Espera">
        <InfoCard label="Tempo de tolerância" value={`${category.toleranceMinutes} minutos`} />
        <InfoCard label="Taxa de espera" value={`${formatPrice(category.waitFeePerMinute)} / min`} />
        <InfoCard label="Tempo máximo" value={`${category.maxWaitMinutes} minutos`} />
      </SectionCard>

      {/* CANCELAMENTO */}
      <SectionCard title="Cancelamento">
        <InfoCard label="Taxa de cancelamento" value={formatPrice(category.cancellationFee ?? 0)} />
        <InfoCard label="Tempo gratuito" value={`${category.freeCancellationMinutes} minutos`} />
      </SectionCard>

      {/* OPERACIONAL */}
      <SectionCard title="Operacional">
        <InfoCard label="Agendamento" value={category.allowsScheduling ? 'Permitido' : 'Não permitido'} />
        <InfoCard label="Intermunicipal" value={category.allowsIntercity ? 'Permitido' : 'Não permitido'} />
        <InfoCard label="Interestadual" value={category.allowsInterstate ? 'Permitido' : 'Não permitido'} />
        <InfoCard label="Aprovação manual" value={category.requiresManualApproval ? 'Sim' : 'Não'} />
      </SectionCard>

      {/* CAPACIDADE E COMODIDADES (RN-077) */}
      <SectionCard title="Capacidade e Comodidades">
        <InfoCard label="Passageiros" value={category.maxPassengers ? `até ${category.maxPassengers}` : 'Não informado'} />
        <InfoCard label="Bagagens" value={category.maxLuggage ? `até ${category.maxLuggage}` : 'Não informado'} />
        <InfoCard label="Pet" value={category.allowsPets ? 'Aceita' : 'Não aceita'} />
      </SectionCard>
    </div>
  );
};

export default VisualizarCategoria;
