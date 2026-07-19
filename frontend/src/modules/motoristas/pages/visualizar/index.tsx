import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Edit3, UserRound } from "lucide-react";
import { buscarMotorista, Motorista } from "../../../../services/motoristas.service";
import { categoriasHabilitadasService, CategoriasHabilitadas } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav, MotoristaStatusBadge, StarRating, SectionCard } from "../../components/shared";

const InfoCard = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
    <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">{label}</p>
    <p className="mt-1.5 text-sm text-neutral-200">{value ?? "—"}</p>
  </div>
);

const VisualizarMotorista: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [categorias, setCategorias] = useState<CategoriasHabilitadas | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([buscarMotorista(id), categoriasHabilitadasService.get(id)])
      .then(([m, c]) => { setMotorista(m); setCategorias(c); })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="p-6 text-white">Carregando motorista...</div>;
  if (!motorista) return <div className="p-6 text-white">Motorista não encontrado.</div>;

  const categoriasAtivas = categorias
    ? [
        categorias.moto && "Moto", categorias.economico && "Econômico", categorias.executivo && "Executivo",
        categorias.suv && "SUV", categorias.taxi && "Táxi",
      ].filter(Boolean).join(", ") || "Nenhuma categoria habilitada"
    : "—";

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader
        title="Visualizar Motorista"
        subtitle="Dados completos e situação atual do motorista."
        back
        actions={
          <button onClick={() => navigate(`/motoristas/${motorista.id}/editar`)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">
            <Edit3 size={15} /> Editar
          </button>
        }
      />
      <MotoristasTopNav />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {motorista.profilePhotoUrl ? (
              <img src={motorista.profilePhotoUrl} alt={motorista.name} className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><UserRound size={26} /></div>
            )}
            <div>
              <h2 className="text-xl font-semibold text-white">{motorista.name}</h2>
              <p className="text-sm text-neutral-400">{motorista.email}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <MotoristaStatusBadge status={motorista.status} />
                <StarRating value={motorista.rating} />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <InfoCard label="CPF" value={motorista.cpf} />
          <InfoCard label="Telefone" value={motorista.phone} />
          <InfoCard label="CNH" value={motorista.cnhNumber ? `${motorista.cnhNumber} (${motorista.cnhCategory ?? "—"})` : "—"} />
          <InfoCard label="Vencimento CNH" value={motorista.cnhExpiry ? new Date(motorista.cnhExpiry).toLocaleDateString("pt-BR") : "—"} />
          <InfoCard label="Cidade / UF" value={motorista.city ? `${motorista.city}/${motorista.state ?? ""}` : "—"} />
          <InfoCard label="Endereço" value={motorista.address} />
          <InfoCard label="Total de Corridas" value={motorista.totalRides.toLocaleString("pt-BR")} />
          <InfoCard label="Cadastrado em" value={new Date(motorista.createdAt).toLocaleDateString("pt-BR")} />
        </div>
      </div>

      <SectionCard title="Categorias Habilitadas">
        <p className="text-sm text-neutral-300">{categoriasAtivas}</p>
      </SectionCard>

      {motorista.suspensionReason && (
        <SectionCard title="Motivo da Restrição Atual">
          <p className="text-sm text-amber-300">{motorista.suspensionReason}</p>
        </SectionCard>
      )}
    </div>
  );
};

export default VisualizarMotorista;
