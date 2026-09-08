import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Edit3, Eye, MoreHorizontal, Plus, Search, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../components/ui/dropdown-menu';
import { useRedeVisao } from '../../../contexts/RedeVisaoContext';
import RedeVisaoBar from '../../../components/RedeVisaoBar';
import AvisoFranquiaObrigatoria from '../../../components/AvisoFranquiaObrigatoria';
import { useTenantObrigatorio } from '../../../hooks/useTenantObrigatorio';
import { serviceCategoriesService, ServiceCategory } from '../../../services/service-categories.service';
import { RegraTarifaDinamica, tarifasDinamicasStore } from './data';

const STATUS_FILTERS = ['Todos', 'Ativos', 'Inativos'] as const;
type StatusFilter = typeof STATUS_FILTERS[number];

const diaCurto = (dia: string) => dia.replace('-feira', '');

const TarifasDinamicas: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;

  // Painel Master sem franquia escolhida ("Toda a Rede"): tarifa dinâmica é
  // configuração comercial de UMA unidade — não pode ser criada sem um tenant.
  const { precisaFranquia, exigirFranquia } = useTenantObrigatorio();

  const handleNovaRegra = () => {
    if (!exigirFranquia()) return;
    navigate('/tarifas-dinamicas/novo');
  };

  const [rules, setRules] = useState<RegraTarifaDinamica[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Todos');

  const reload = () => { tarifasDinamicasStore.list(tenantId).then(setRules); };

  useEffect(() => {
    reload();
    serviceCategoriesService.list(tenantId).then(setCategories).catch(() => setCategories([]));
  }, [tenantId]);

  const categoriaNome = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

  const filtered = useMemo(() => {
    return rules.filter((rule) => {
      const matchesText = rule.nome.toLowerCase().includes(search.toLowerCase());
      const matchesStatus =
        statusFilter === 'Todos' ||
        (statusFilter === 'Ativos' && rule.status === 'Ativo') ||
        (statusFilter === 'Inativos' && rule.status === 'Inativo');
      return matchesText && matchesStatus;
    });
  }, [rules, search, statusFilter]);

  const totals = useMemo(
    () => ({
      total: rules.length,
      ativas: rules.filter((r) => r.status === 'Ativo').length,
      inativas: rules.filter((r) => r.status === 'Inativo').length,
    }),
    [rules]
  );

  const handleToggleActive = (id: string) => {
    tarifasDinamicasStore.toggleActive(id).then(reload);
  };

  const handleDuplicate = (id: string) => {
    tarifasDinamicasStore.duplicate(id).then(reload);
  };

  const handleDelete = (id: string) => {
    if (!window.confirm('Deseja confirmar a exclusão desta regra?')) return;
    tarifasDinamicasStore.remove(id).then(reload);
  };

  return (
    <div className="p-6 text-white space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-2xl font-bold">Tarifas Dinâmicas</h1>
          <p className="mt-1 text-sm text-neutral-400">Gerencie as regras de acréscimo tarifário por dia e horário.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            onClick={handleNovaRegra}
            title={precisaFranquia ? 'Selecione uma franquia na barra Visualização da Rede' : undefined}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"
          >
            <Plus size={16} /> Nova Regra
          </button>
        </div>
      </div>

      <RedeVisaoBar />

      {precisaFranquia && <AvisoFranquiaObrigatoria />}

      <div className="flex flex-nowrap gap-2">
        <button className="shrink-0 rounded-full px-4 py-2 text-sm font-medium transition bg-[#0055FF] text-white">
          Regras Dinâmicas
        </button>
        <button onClick={() => navigate('/tarifas-dinamicas/tarifa-base')} className="shrink-0 rounded-full px-4 py-2 text-sm font-medium transition bg-neutral-900 text-neutral-300 hover:bg-neutral-800">
          Tarifa Base
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-md">
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Total de Regras</p>
          <p className="mt-2 text-3xl font-bold text-white">{totals.total}</p>
        </div>
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-md">
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Regras Ativas</p>
          <p className="mt-2 text-3xl font-bold text-emerald-300">{totals.ativas}</p>
        </div>
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-md">
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Regras Inativas</p>
          <p className="mt-2 text-3xl font-bold text-amber-300">{totals.inativas}</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome da regra"
              className="w-full rounded-xl border border-neutral-700 bg-neutral-950 py-2.5 pl-11 pr-4 text-sm text-white outline-none transition focus:border-[#0055FF]"
            />
          </div>

          <div className="flex flex-nowrap gap-2">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${statusFilter === status ? 'bg-[#0055FF] text-white' : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800'}`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Nome da Regra</th>
                <th className="px-4 py-3">Dias Aplicados</th>
                <th className="px-4 py-3">Qtd. Horários</th>
                <th className="px-4 py-3">Categorias</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-neutral-400">
                    Nenhuma regra encontrada. Ajuste o filtro ou crie uma nova regra.
                  </td>
                </tr>
              ) : (
                filtered.map((rule) => (
                  <tr key={rule.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                    <td className="px-4 py-2.5 align-middle font-semibold text-white">{rule.nome}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">
                      {rule.dias.length === 7 ? 'Todos os dias' : rule.dias.map(diaCurto).join(', ')}
                    </td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{rule.horarios.length} Horários</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">
                      {rule.aplicacao === 'Todas'
                        ? 'Todas Categorias'
                        : rule.categoriasIds.length > 0
                          ? rule.categoriasIds.map(categoriaNome).join(', ')
                          : '—'}
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${rule.status === 'Ativo' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>
                        {rule.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <DropdownMenu>
                        <DropdownMenuTrigger className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                          <MoreHorizontal size={16} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" sideOffset={8}>
                          <DropdownMenuItem onClick={() => navigate(`/tarifas-dinamicas/${rule.id}`)}>
                            <Eye size={16} /> Visualizar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/tarifas-dinamicas/${rule.id}/editar`)}>
                            <Edit3 size={16} /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleDuplicate(rule.id)}>
                            <Copy size={16} /> Duplicar
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => handleToggleActive(rule.id)}>
                            {rule.status === 'Ativo' ? <ToggleLeft size={16} /> : <ToggleRight size={16} />}
                            {rule.status === 'Ativo' ? 'Desativar' : 'Ativar'}
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-rose-400" onClick={() => handleDelete(rule.id)}>
                            <Trash2 size={16} /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default TarifasDinamicas;
