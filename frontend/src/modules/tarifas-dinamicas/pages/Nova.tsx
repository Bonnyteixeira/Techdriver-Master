import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle } from 'lucide-react';
import { useRedeVisao } from '../../../contexts/RedeVisaoContext';
import RedeVisaoBar from '../../../components/RedeVisaoBar';
import AvisoFranquiaObrigatoria from '../../../components/AvisoFranquiaObrigatoria';
import { useTenantObrigatorio } from '../../../hooks/useTenantObrigatorio';
import { useToast } from '../../../components/ui/toast';
import DynamicFareForm, { DynamicFareFormValues } from './DynamicFareForm';
import { tarifasDinamicasStore } from './data';

const NovaRegraTarifaDinamica: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { toast } = useToast();
  const { precisaFranquia: matrizSemFranquia, exigirFranquia } = useTenantObrigatorio();
  const tenantId = rede.tenantId;
  const [saved, setSaved] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const handleSubmit = async (form: DynamicFareFormValues) => {
    setErro(null);
    if (!exigirFranquia()) return;
    try {
      await tarifasDinamicasStore.create(form, tenantId);
      setSaved(true);
      setTimeout(() => navigate('/tarifas-dinamicas'), 1200);
    } catch (e: unknown) {
      const anyErr = e as { response?: { data?: { message?: string | string[] } } };
      const apiMessage = anyErr?.response?.data?.message;
      const msg = (Array.isArray(apiMessage) ? apiMessage.join(' · ') : apiMessage) ?? 'Não foi possível salvar a regra. Tente novamente.';
      setErro(msg);
      toast({ variant: 'destructive', title: 'Não foi possível salvar', description: msg });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Regra criada com sucesso!</h2>
        <p className="text-neutral-400 text-sm">
          {rede.franquiaSelecionadaNome
            ? `A nova regra de tarifa dinâmica já está disponível para ${rede.franquiaSelecionadaNome}.`
            : 'A nova regra de tarifa dinâmica já está disponível.'}
        </p>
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

      <RedeVisaoBar />

      <div>
        <h1 className="text-2xl font-bold">Nova Regra de Tarifa Dinâmica</h1>
        <p className="text-neutral-400 text-sm mt-1">Configure dias, horários, percentual de acréscimo e categorias aplicáveis.</p>
      </div>

      {matrizSemFranquia && <AvisoFranquiaObrigatoria />}

      {erro && !matrizSemFranquia && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-800/40 bg-red-950/20 p-4 text-sm text-red-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      <DynamicFareForm
        tenantId={tenantId}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/tarifas-dinamicas')}
        submitLabel="Salvar Regra"
      />
    </div>
  );
};

export default NovaRegraTarifaDinamica;
