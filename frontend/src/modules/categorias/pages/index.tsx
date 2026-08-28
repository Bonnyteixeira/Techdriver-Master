import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Download, Edit3, Eye, MoreHorizontal, Plus, Search, Trash2, ToggleLeft, ToggleRight } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../components/ui/dropdown-menu';
import { serviceCategoriesService, ServiceCategory } from '../../../services/service-categories.service';
import { useRedeVisao } from '../../../contexts/RedeVisaoContext';
import RedeVisaoBar from '../../../components/RedeVisaoBar';

const STATUS_FILTERS = ['Todas', 'Ativas', 'Inativas'] as const;

type StatusFilter = typeof STATUS_FILTERS[number];

const Categorias: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Todas');
  const [processing, setProcessing] = useState(false);

  const load = async () => {
    setLoading(true);
    const list = await serviceCategoriesService.list(tenantId).catch(() => []);
    setCategories(list);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [tenantId]);

  const filtered = useMemo(() => {
    return categories.filter((category) => {
      const normalized = `${category.name} ${category.description || ''} ${category.vehicleType || ''}`.toLowerCase();
      const matchesText = normalized.includes(search.toLowerCase());
      const matchesStatus =
        statusFilter === 'Todas' ||
        (statusFilter === 'Ativas' && category.active) ||
        (statusFilter === 'Inativas' && !category.active);
      return matchesText && matchesStatus;
    });
  }, [categories, search, statusFilter]);

  const handleExport = () => {
    const header = ['Nome', 'Tipo de Veículo', 'Preço Base', 'Preço KM', 'Preço Minuto', 'Preço Mínimo', 'Status', 'Data de Cadastro'];
    const rows = filtered.map((category) => [
      category.name,
      category.vehicleType ?? 'CARRO',
      category.baseFare.toFixed(2),
      category.pricePerKm.toFixed(2),
      category.pricePerMinute.toFixed(2),
      category.minimumFare.toFixed(2),
      category.active ? 'Ativo' : 'Inativo',
      new Date(category.createdAt).toLocaleDateString('pt-BR'),
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')).join('\n');
    const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `categorias-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const updateCategory = (updated: ServiceCategory) => {
    setCategories((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleToggleActive = async (id: string) => {
    setProcessing(true);
    const updated = await serviceCategoriesService.toggleActive(id).catch(() => null);
    if (updated) updateCategory(updated);
    setProcessing(false);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deseja confirmar a exclusão desta categoria?')) return;
    setProcessing(true);
    await serviceCategoriesService.remove(id).catch(() => null);
    setCategories((prev) => prev.filter((item) => item.id !== id));
    setProcessing(false);
  };

  const handleDuplicate = async (category: ServiceCategory) => {
    const copy = {
      ...category,
      id: undefined,
      name: `${category.name} • Cópia`,
      active: false,
      createdAt: undefined,
      updatedAt: undefined,
    } as Partial<ServiceCategory>;
    setProcessing(true);
    const created = await serviceCategoriesService.create(copy).catch(() => null);
    if (created) setCategories((prev) => [created, ...prev]);
    setProcessing(false);
  };

  return (
    <div className="p-6 text-white space-y-6">
      <RedeVisaoBar />
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-2xl font-bold">Categorias</h1>
          <p className="mt-1 text-sm text-neutral-400">
            {rede.isMaster
              ? (rede.franquiaSelecionadaNome
                  ? `Categorias de ${rede.franquiaSelecionadaNome}. Preços e regras são definidos pela franquia.`
                  : 'Selecione uma franquia acima para criar ou editar categorias.')
              : 'Gerencie as categorias e a precificação da sua operação.'}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
          >
            <Download size={15} /> Exportar
          </button>
          <button
            onClick={() => navigate('/categorias/novo')}
            disabled={rede.isMaster && !tenantId}
            title={rede.isMaster && !tenantId ? 'Selecione uma franquia na barra acima' : undefined}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus size={16} /> Nova Categoria
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-md">
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Total de Categorias</p>
          <p className="mt-2 text-3xl font-bold text-white">{categories.length}</p>
        </div>
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-md">
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Ativas</p>
          <p className="mt-2 text-3xl font-bold text-emerald-300">{categories.filter((item) => item.active).length}</p>
        </div>
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-md">
          <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Inativas</p>
          <p className="mt-2 text-3xl font-bold text-amber-300">{categories.filter((item) => !item.active).length}</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, descrição ou tipo de veículo"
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
                  <th className="px-4 py-3">Imagem</th>
                  <th className="px-4 py-3">Nome da Categoria</th>
                  <th className="px-4 py-3">Tipo de Veículo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Ações</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando categorias...</td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma categoria encontrada.</td>
                  </tr>
                ) : (
                  filtered.map((category) => (
                    <tr key={category.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                      <td className="px-4 py-2.5 align-middle">
                        <div className="h-10 w-10 overflow-hidden rounded-lg bg-neutral-800">
                          {category.imageUrl ? (
                            <img src={category.imageUrl} alt={category.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-neutral-500 text-xs">--</div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 align-middle font-semibold text-white">{category.name}</td>
                      <td className="px-4 py-2.5 align-middle text-neutral-300">{category.vehicleType ?? 'Carro'}</td>
                      <td className="px-4 py-2.5 align-middle">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${category.active ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>
                          {category.active ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 align-middle">
                        <DropdownMenu>
                          <DropdownMenuTrigger className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                            <MoreHorizontal size={16} />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" sideOffset={8}>
                            <DropdownMenuItem onClick={() => navigate(`/categorias/${category.id}`)}>
                              <Eye size={16} /> Visualizar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => navigate(`/categorias/${category.id}/editar`)}>
                              <Edit3 size={16} /> Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void handleDuplicate(category)}>
                              <Copy size={16} /> Duplicar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => void handleToggleActive(category.id)}>
                              {category.active ? <ToggleLeft size={16} /> : <ToggleRight size={16} />} {category.active ? 'Desativar' : 'Ativar'}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-rose-400" onClick={() => void handleDelete(category.id)}>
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

export default Categorias;
