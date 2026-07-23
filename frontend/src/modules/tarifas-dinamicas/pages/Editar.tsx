import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, Trash2 } from 'lucide-react';
import DynamicFareForm, { DynamicFareFormValues } from './DynamicFareForm';
import { RegraTarifaDinamica, tarifasDinamicasStore } from './data';

const EditarRegraTarifaDinamica: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [rule, setRule] = useState<RegraTarifaDinamica | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!id) return;
    tarifasDinamicasStore.get(id).then((r) => setRule(r ?? null));
  }, [id]);

  const handleSubmit = async (form: DynamicFareFormValues) => {
    if (!id) return;
    setSaving(true);
    const updated = await tarifasDinamicasStore.update(id, form);
    if (updated) {
      setRule(updated);
      setMessage('Regra atualizada com sucesso.');
    }
    setSaving(false);
  };

  const handleDuplicate = () => {
    if (!id) return;
    tarifasDinamicasStore.duplicate(id).then(() => setMessage('Regra duplicada com sucesso.'));
  };

  const handleToggleActive = () => {
    if (!id) return;
    tarifasDinamicasStore.toggleActive(id).then((updated) => { if (updated) setRule(updated); });
  };

  const handleDelete = () => {
    if (!id || !window.confirm('Deseja excluir esta regra?')) return;
    tarifasDinamicasStore.remove(id).then(() => navigate('/tarifas-dinamicas'));
  };

  if (rule === undefined) {
    return <div className="p-6 text-white">Carregando regra...</div>;
  }

  if (rule === null) {
    return <div className="p-6 text-white">Regra não encontrada.</div>;
  }

  return (
    <div className="p-6 space-y-5 text-white">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Editar Regra</h1>
          <p className="text-neutral-400 text-sm mt-1">Atualize dias, horários, percentuais e categorias da regra.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate(-1)} className="rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm text-neutral-200 hover:bg-neutral-800 transition">
            Voltar
          </button>
          <button type="button" onClick={handleDuplicate} className="rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition inline-flex items-center gap-1.5">
            <Copy size={15} /> Duplicar Regra
          </button>
          <button type="button" onClick={handleToggleActive} className="rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition">
            {rule.status === 'Ativo' ? 'Desativar Regra' : 'Ativar Regra'}
          </button>
          <button type="button" onClick={handleDelete} className="rounded-lg bg-red-900 px-3.5 py-2 text-sm text-red-100 hover:bg-red-800 transition inline-flex items-center gap-1.5">
            <Trash2 size={15} /> Excluir Regra
          </button>
        </div>
      </div>

      {message && <div className="rounded-lg border border-emerald-700 bg-emerald-900/20 p-3.5 text-sm text-emerald-200">{message}</div>}

      <DynamicFareForm
        initialValue={rule}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/tarifas-dinamicas')}
        submitLabel={saving ? 'Salvando...' : 'Salvar Alterações'}
      />
    </div>
  );
};

export default EditarRegraTarifaDinamica;
