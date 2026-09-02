import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import DynamicFareForm, { DynamicFareFormValues } from './DynamicFareForm';
import { tarifasDinamicasStore } from './data';

const NovaRegraTarifaDinamica: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (form: DynamicFareFormValues) => {
    await tarifasDinamicasStore.create(form, user?.tenantId ?? undefined);
    setSaved(true);
    setTimeout(() => navigate('/tarifas-dinamicas'), 1200);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Regra criada com sucesso!</h2>
        <p className="text-neutral-400 text-sm">A nova regra de tarifa dinâmica já está disponível.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5 text-white">
      <button
        onClick={() => navigate(-1)}
        className="px-3.5 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold">Nova Regra de Tarifa Dinâmica</h1>
        <p className="text-neutral-400 text-sm mt-1">Configure dias, horários, percentual de acréscimo e categorias aplicáveis.</p>
      </div>

      <DynamicFareForm
        onSubmit={handleSubmit}
        onCancel={() => navigate('/tarifas-dinamicas')}
        submitLabel="Salvar Regra"
      />
    </div>
  );
};

export default NovaRegraTarifaDinamica;
