import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Copy, Hexagon, Trash2, ToggleLeft, ToggleRight } from "lucide-react";
import CercaForm, { CercaFormValues, cercaToFormValues } from "../CercaForm";
import { cercasGeograficasService, CercaGeografica } from "../../../../services/cercas-geograficas.service";
import { useAuth } from "../../../../contexts/AuthContext";

const EditarCerca: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [cerca, setCerca] = useState<CercaGeografica | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    cercasGeograficasService.get(id).then(setCerca).finally(() => setLoading(false));
  }, [id]);

  const handleSubmit = async (values: CercaFormValues) => {
    if (!id) return;
    setSaving(true);
    const updated = await cercasGeograficasService.update(id, { ...values, tenantId }).catch(() => null);
    if (updated) {
      setCerca(updated);
      setMessage("Cerca atualizada com sucesso.");
    }
    setSaving(false);
  };

  const handleDuplicar = async () => {
    if (!id) return;
    setSaving(true);
    const copia = await cercasGeograficasService.duplicate(id).catch(() => null);
    setSaving(false);
    if (copia) setMessage(`Cerca duplicada como "${copia.nome}".`);
  };

  const handleToggleAtiva = async () => {
    if (!id) return;
    setSaving(true);
    const updated = await cercasGeograficasService.toggleActive(id).catch(() => null);
    if (updated) setCerca(updated);
    setSaving(false);
  };

  const handleExcluir = async () => {
    if (!id || !window.confirm("Deseja excluir esta cerca geográfica?")) return;
    setSaving(true);
    await cercasGeograficasService.remove(id);
    setSaving(false);
    navigate("/cercas-geograficas/listagem");
  };

  if (loading) return <div className="p-6 text-white">Carregando cerca...</div>;
  if (!cerca) return <div className="p-6 text-white">Cerca geográfica não encontrada.</div>;

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6 text-white">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: "#3C82FF1A", color: "#3C82FF", boxShadow: "0 0 16px #3C82FF33" }}>
            <Hexagon size={20} />
          </span>
          <div>
            <h1 className="text-2xl font-bold">Editar Cerca</h1>
            <p className="mt-1 text-sm text-neutral-400">Atualize a área, regras e identidade visual desta cerca geográfica.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate(-1)} className="rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm text-neutral-200 transition hover:bg-neutral-800">
            Voltar
          </button>
          <button type="button" onClick={() => void handleDuplicar()} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white transition hover:bg-neutral-700">
            <Copy size={15} /> Duplicar Cerca
          </button>
          <button type="button" onClick={() => void handleToggleAtiva()} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white transition hover:bg-neutral-700">
            {cerca.status === "Ativa" ? <ToggleLeft size={15} /> : <ToggleRight size={15} />} {cerca.status === "Ativa" ? "Desativar Cerca" : "Ativar Cerca"}
          </button>
          <button type="button" onClick={() => void handleExcluir()} className="inline-flex items-center gap-1.5 rounded-lg bg-red-900 px-3.5 py-2 text-sm text-red-100 transition hover:bg-red-800">
            <Trash2 size={15} /> Excluir Cerca
          </button>
        </div>
      </div>

      {message && <div className="rounded-lg border border-emerald-700 bg-emerald-900/20 p-3.5 text-sm text-emerald-200">{message}</div>}

      <CercaForm
        initialValue={cercaToFormValues(cerca)}
        onSubmit={handleSubmit}
        onCancel={() => navigate("/cercas-geograficas/listagem")}
        submitLabel={saving ? "Salvando..." : "Salvar Alterações"}
      />
    </div>
  );
};

export default EditarCerca;
