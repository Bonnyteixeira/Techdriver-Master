import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArchiveRestore, Copy, Download, Edit3, Eye, MoreHorizontal, Plus, Search, Trash2, ToggleLeft, ToggleRight, Layers, CheckCircle2, CircleSlash, Archive } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../components/ui/dropdown-menu';
import { serviceCategoriesService, ServiceCategory } from '../../../services/service-categories.service';
import { useRedeVisao } from '../../../contexts/RedeVisaoContext';
import RedeVisaoBar from '../../../components/RedeVisaoBar';
import { useToast } from '../../../components/ui/toast';

const msgErro = (e: unknown, fallback: string): string =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;

const STATUS_FILTERS = ['Todas', 'Ativas', 'Inativas', 'Arquivadas'] as const;

type StatusFilter = typeof STATUS_FILTERS[number];

const Categorias: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { toast } = useToast();
  const tenantId = rede.tenantId;

  // Ressalva 3 — os cards de contagem sempre refletem o MESMO universo,
  // independente da aba: `vivas` = não-arquivadas (Total/Ativas/Inativas),
  // `arquivadasList` = soft-deleted (card "Arquivadas"). A tabela é que troca
  // de fonte conforme a aba. Antes os cards contavam só o que a aba carregou —
  // na aba "Arquivadas" o "Total" virava a contagem de arquivadas.
  const [vivas, setVivas] = useState<ServiceCategory[]>([]);
  const [arquivadasList, setArquivadasList] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Todas');
  const [processing, setProcessing] = useState(false);

  const arquivadas = statusFilter === 'Arquivadas';
  const categories = arquivadas ? arquivadasList : vivas;

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [v, a] = await Promise.all([
        serviceCategoriesService.list(tenantId, false, false),
        serviceCategoriesService.list(tenantId, false, true),
      ]);
      setVivas(v);
      setArquivadasList(a);
    } catch (e: any) {
      // Antes o erro era engolido (.catch(() => [])) e a tela dizia só
      // "Nenhuma categoria encontrada" — mascarava um 403 de módulo/permissão.
      setVivas([]);
      setArquivadasList([]);
      setLoadError(e?.response?.data?.message ?? 'Não foi possível carregar as categorias.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  const filtered = useMemo(() => {
    return categories.filter((category) => {
      const normalized = `${category.name} ${category.description || ''} ${category.vehicleType || ''}`.toLowerCase();
      const matchesText = normalized.includes(search.toLowerCase());
      const matchesStatus =
        statusFilter === 'Todas' || statusFilter === 'Arquivadas' ||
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
    const blob = new Blob(["﻿" + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `categorias-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // CAT-08 — nunca engolir erro: feedback via toast e recarrega as DUAS fontes
  // (vivas + arquivadas) só depois do sucesso confirmado pelo backend, pra os
  // cards de contagem ficarem sempre coerentes.
  const handleToggleActive = async (id: string) => {
    setProcessing(true);
    try {
      const updated = await serviceCategoriesService.toggleActive(id);
      await load();
      toast({ variant: 'success', title: updated.active ? 'Categoria ativada' : 'Categoria desativada', description: updated.name });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Não foi possível alterar o status', description: msgErro(e, 'Tente novamente.') });
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Arquivar esta categoria? O histórico de corridas e os vínculos são preservados; ela deixa de aparecer no app e pode ser restaurada depois.')) return;
    setProcessing(true);
    try {
      await serviceCategoriesService.remove(id);
      await load();
      toast({ variant: 'success', title: 'Categoria arquivada' });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Não foi possível arquivar', description: msgErro(e, 'Tente novamente.') });
    } finally {
      setProcessing(false);
    }
  };

  const handleRestore = async (id: string) => {
    setProcessing(true);
    try {
      await serviceCategoriesService.restore(id);
      await load();
      toast({ variant: 'success', title: 'Categoria restaurada', description: 'Ela voltou para a lista (inativa até você reativá-la).' });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Não foi possível restaurar', description: msgErro(e, 'Tente novamente.') });
    } finally {
      setProcessing(false);
    }
  };

  const handleDuplicate = async (category: ServiceCategory) => {
    const { id: _id, createdAt: _c, updatedAt: _u, ...campos } = category;
    const { deletedAt: _d, ...limpo } = campos as Record<string, unknown>;
    const copy = { ...limpo, name: `${category.name} • Cópia`, active: false } as Partial<ServiceCategory>;
    setProcessing(true);
    try {
      const created = await serviceCategoriesService.create(copy);
      await load();
      toast({ variant: 'success', title: 'Categoria duplicada', description: created.name });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Não foi possível duplicar', description: msgErro(e, 'Tente novamente.') });
    } finally {
      setProcessing(false);
    }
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

      {loadError && (
        <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3.5 text-sm text-red-300">
          {loadError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {([
          { filtro: 'Todas' as StatusFilter, label: 'Total de Categorias', valor: vivas.length, sub: 'não arquivadas', cor: '#3C82FF', valorCls: 'text-white', icon: <Layers size={15} /> },
          { filtro: 'Ativas' as StatusFilter, label: 'Ativas', valor: vivas.filter((item) => item.active).length, cor: '#22C55E', valorCls: 'text-emerald-300', icon: <CheckCircle2 size={15} /> },
          { filtro: 'Inativas' as StatusFilter, label: 'Inativas', valor: vivas.filter((item) => !item.active).length, cor: '#F59E0B', valorCls: 'text-amber-300', icon: <CircleSlash size={15} /> },
          { filtro: 'Arquivadas' as StatusFilter, label: 'Arquivadas', valor: arquivadasList.length, cor: '#A3A3A3', valorCls: 'text-neutral-400', icon: <Archive size={15} /> },
        ]).map((card) => {
          const ativo = statusFilter === card.filtro;
          return (
            <button
              key={card.filtro}
              type="button"
              onClick={() => setStatusFilter(card.filtro)}
              aria-pressed={ativo}
              className={`group relative overflow-hidden rounded-2xl border p-4 text-left shadow-md transition-all duration-200 hover:-translate-y-0.5 ${ativo ? 'border-neutral-600 bg-neutral-800/60' : 'border-neutral-800 bg-neutral-900 hover:border-neutral-700'}`}
            >
              <div
                className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-50"
                style={{ background: card.cor }}
              />
              <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${card.cor}, transparent)` }} />
              <div className="relative flex items-center gap-2">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105"
                  style={{ backgroundColor: `${card.cor}1A`, color: card.cor, boxShadow: `0 0 14px ${card.cor}22` }}
                >
                  {card.icon}
                </span>
                <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500">{card.label}</p>
              </div>
              <p className={`relative mt-2 text-3xl font-bold ${card.valorCls}`}>{card.valor}</p>
              <p className="relative mt-1 text-[11px] text-neutral-600">{card.sub ?? ' '}</p>
            </button>
          );
        })}
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, descrição ou tipo de veículo"
              className="h-9 w-full rounded-lg border border-neutral-700 bg-neutral-950 pl-10 pr-4 text-sm text-white shadow-sm transition-colors placeholder:text-neutral-500 hover:border-neutral-600"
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
                        {arquivadas ? (
                          <span className="inline-flex rounded-full bg-neutral-500/10 px-2.5 py-0.5 text-xs font-semibold text-neutral-400">Arquivada</span>
                        ) : (
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${category.active ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>
                            {category.active ? 'Ativo' : 'Inativo'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 align-middle">
                        {arquivadas ? (
                          <button
                            onClick={() => void handleRestore(category.id)}
                            disabled={processing}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#0055FF] disabled:opacity-50"
                          >
                            <ArchiveRestore size={14} /> Restaurar
                          </button>
                        ) : (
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
                                <Trash2 size={16} /> Arquivar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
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
