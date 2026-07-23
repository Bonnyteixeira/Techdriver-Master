import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3 } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { serviceCategoriesService, ServiceCategory } from '../../../services/service-categories.service';
import { RegraTarifaDinamica, tarifasDinamicasStore } from './data';

const formatCurrency = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const InfoCard = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
    <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">{label}</p>
    <p className="mt-1.5 text-sm text-neutral-200">{value}</p>
  </div>
);

const SectionCard = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
    <h2 className="text-lg font-semibold text-white">{title}</h2>
    <div className="mt-4 space-y-3">{children}</div>
  </div>
);

const VisualizarRegraTarifaDinamica: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [rule, setRule] = useState<RegraTarifaDinamica | null | undefined>(undefined);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [simValorBase] = useState(20);

  useEffect(() => {
    if (!id) return;
    tarifasDinamicasStore.get(id).then((r) => setRule(r ?? null));
    serviceCategoriesService.list(user?.tenantId ?? undefined).then(setCategories).catch(() => setCategories([]));
  }, [id, user?.tenantId]);

  if (rule === undefined) {
    return <div className="p-6 text-white">Carregando regra...</div>;
  }

  if (rule === null) {
    return <div className="p-6 text-white">Regra não encontrada.</div>;
  }

  const categoriaNome = (catId: string) => categories.find((c) => c.id === catId)?.name ?? catId;

  return (
    <div className="p-6 space-y-5 text-white">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Visualizar Regra</h1>
          <p className="text-neutral-400 text-sm mt-1">Dados completos da regra de tarifa dinâmica.</p>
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
            onClick={() => navigate(`/tarifas-dinamicas/${rule.id}/editar`)}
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
            <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Regra</p>
            <h2 className="mt-1.5 text-xl font-semibold text-white">{rule.nome}</h2>
            <p className="mt-1.5 text-sm text-neutral-400">{rule.descricao || 'Sem descrição.'}</p>
          </div>
          <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
            <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</p>
            <p className={`mt-1 font-semibold ${rule.status === 'Ativo' ? 'text-emerald-300' : 'text-amber-300'}`}>{rule.status}</p>
          </div>
        </div>
      </div>

      {/* DIAS APLICADOS */}
      <SectionCard title="Dias Aplicados">
        <div className="flex flex-wrap gap-2">
          {rule.dias.length === 0 ? (
            <p className="text-sm text-neutral-500">Nenhum dia configurado.</p>
          ) : (
            rule.dias.map((dia) => (
              <span key={dia} className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
                {dia}
              </span>
            ))
          )}
        </div>
      </SectionCard>

      {/* HORÁRIOS */}
      <SectionCard title="Horários">
        {rule.horarios.length === 0 ? (
          <p className="text-sm text-neutral-500">Nenhuma faixa horária configurada.</p>
        ) : (
          rule.horarios.map((h) => (
            <div key={h.id} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-3 text-sm">
              <span className="text-neutral-300">{h.horaInicio} às {h.horaFim}</span>
              <span className="font-semibold text-emerald-300">+{h.percentual}%</span>
            </div>
          ))
        )}
      </SectionCard>

      {/* CATEGORIAS APLICADAS */}
      <SectionCard title="Categorias Aplicadas">
        {rule.aplicacao === 'Todas' ? (
          <p className="text-sm text-neutral-300">Todas as Categorias</p>
        ) : rule.categoriasIds.length === 0 ? (
          <p className="text-sm text-neutral-500">Nenhuma categoria selecionada.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {rule.categoriasIds.map((catId) => (
              <span key={catId} className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
                🏷 {categoriaNome(catId)}
              </span>
            ))}
          </div>
        )}
      </SectionCard>

      {/* SIMULAÇÃO */}
      <div className="rounded-xl border border-blue-500/30 bg-neutral-900 p-5">
        <h2 className="text-lg font-semibold text-white">Simulação</h2>
        <p className="text-sm text-neutral-400 mt-1">Exemplo de cálculo com valor base de {formatCurrency(simValorBase)}.</p>
        <div className="mt-4 space-y-2">
          {rule.horarios.length === 0 ? (
            <p className="text-sm text-neutral-500">Sem faixas horárias para simular.</p>
          ) : (
            rule.horarios.map((h) => (
              <div key={h.id} className="flex items-center justify-between text-sm">
                <span className="text-neutral-300">{h.horaInicio} às {h.horaFim} <span className="text-blue-300">(+{h.percentual}%)</span></span>
                <span className="font-semibold text-white">{formatCurrency(simValorBase * (1 + h.percentual / 100))}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default VisualizarRegraTarifaDinamica;
