import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle, Radar } from "lucide-react";
import CercaForm, { CercaFormValues, cercaToFormValues } from "../../cercas-geograficas/pages/CercaForm";
import { cercasGeograficasService, CercaGeografica, CategoriaUrbana } from "../../../services/cercas-geograficas.service";
import { useAuth } from "../../../contexts/AuthContext";
import { useCarregamento } from "../../../hooks/useCarregamento";

export interface UrbanZoneFormProps {
  categoriaUrbana: CategoriaUrbana;
  titulo: string;
  basePath: string;
}

// Compartilhado pelas telas "Zonas Urbanas"/"Áreas Operacionais" — cria ou
// edita conforme haja :id na rota, reusando o mesmo CercaForm (e a mesma
// tabela geofences) do módulo Cercas Geográficas.
const UrbanZoneForm: React.FC<UrbanZoneFormProps> = ({ categoriaUrbana, titulo, basePath }) => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [cerca, setCerca] = useState<CercaGeografica | null>(null);

  const [saved, setSaved] = useState(false);

  const carregamento = useCarregamento(() => {
    if (!id) return;
    return cercasGeograficasService.get(id).then(setCerca);
  }, [id]);
  // Sem id (criação) não há nada a carregar — nem por um tick.
  const loading = !!id && carregamento.loading;

  const handleSubmit = async (values: CercaFormValues) => {
    if (id) {
      const updated = await cercasGeograficasService.update(id, { ...values, tenantId }).catch(() => null);
      if (updated) setCerca(updated);
    } else {
      await cercasGeograficasService.create({ ...values, tenantId });
    }
    setSaved(true);
    setTimeout(() => navigate(basePath), 1400);
  };

  if (loading) return <div className="p-6 text-white">Carregando...</div>;
  if (id && !cerca) return <div className="p-6 text-white">Registro não encontrado.</div>;

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">{id ? "Alterações salvas com sucesso!" : `${titulo} criada com sucesso!`}</h2>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 text-white">
      <button
        onClick={() => navigate(basePath)}
        className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-neutral-300 transition-all hover:bg-neutral-700"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: "#3C82FF1A", color: "#3C82FF", boxShadow: "0 0 16px #3C82FF33" }}>
          <Radar size={20} />
        </span>
        <h1 className="text-2xl font-bold">{id ? `Editar ${titulo}` : `Nova ${titulo}`}</h1>
      </div>

      <CercaForm
        initialValue={cerca ? cercaToFormValues(cerca) : undefined}
        categoriaUrbana={categoriaUrbana}
        onSubmit={handleSubmit}
        onCancel={() => navigate(basePath)}
        submitLabel={id ? "Salvar Alterações" : "Salvar"}
      />
    </div>
  );
};

export default UrbanZoneForm;
