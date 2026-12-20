import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArchiveRestore, Copy, Download, Edit3, Eye, MoreHorizontal, Plus, Search, Trash2, ToggleLeft, ToggleRight, Layers, CheckCircle2, CircleSlash, Archive, LayoutGrid, List, Clock, ImageOff, TrendingUp } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../components/ui/dropdown-menu';
import { serviceCategoriesService, ServiceCategory } from '../../../services/service-categories.service';
import { useRedeVisao } from '../../../contexts/RedeVisaoContext';
import RedeVisaoBar from '../../../components/RedeVisaoBar';
import AvisoFranquiaObrigatoria from '../../../components/AvisoFranquiaObrigatoria';
import { useTenantObrigatorio } from '../../../hooks/useTenantObrigatorio';
import { useToast } from '../../../components/ui/toast';
import { useCarregamento } from '../../../hooks/useCarregamento';

const msgErro = (e: unknown, fallback: string): string =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;

const STATUS_FILTERS = ['Todas', 'Ativas', 'Inativas', 'Arquivadas'] as const;

type StatusFilter = typeof STATUS_FILTERS[number];

type ViewMode = 'lista' | 'cards';
const VIEW_STORAGE_KEY = 'techdriver-categorias-view';

const brl = (v: number) => `R$ ${Number(v ?? 0).toFixed(2)}`;
const dataBR = (v?: string) => (v ? new Date(v).toLocaleDateString('pt-BR') : '--');

const SERVICE_TYPE_LABEL: Record<string, string> = {
  PASSENGER: 'Passageiro',
  MOTOTAXI: 'Mototáxi',
  DELIVERY: 'Entrega',
  CORPORATE: 'Corporativo',
  SCHEDULED: 'Agendado',
};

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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Todas');
  const [processing, setProcessing] = useState(false);
  const [view, setView] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_STORAGE_KEY) === 'cards' ? 'cards' : 'lista';
    } catch {
      return 'lista';
    }
  });

  const trocarView = (v: ViewMode) => {
    setView(v);
    try { localStorage.setItem(VIEW_STORAGE_KEY, v); } catch { /* ignore */ }
  };

  // Painel Master sem franquia escolhida ("Toda a Rede"): categoria é
  // configuração comercial de UMA unidade — não pode ser criada sem um tenant.
  const { precisaFranquia, exigirFranquia } = useTenantObrigatorio();

  const handleNovaCategoria = () => {
    if (!exigirFranquia()) return;
    navigate('/categorias/novo');
  };

  const arquivadas = statusFilter === 'Arquivadas';
  const categories = arquivadas ? arquivadasList : vivas;

  const { loading, recarregar: load } = useCarregamento(async () => {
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
    }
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

  // Ações reaproveitadas pela tabela e pelos cards.
  const renderAcoes = (category: ServiceCategory) =>
    arquivadas ? (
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
    );

  const renderStatusBadge = (category: ServiceCategory) =>
    arquivadas ? (
      <span className="inline-flex rounded-full bg-neutral-500/10 px-2.5 py-0.5 text-xs font-semibold text-neutral-400">Arquivada</span>
    ) : (
      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${category.active ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>
        {category.active ? 'Ativo' : 'Inativo'}
      </span>
    );

  return (
    <div className="p-6 text-white space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-2xl font-bold">Categorias</h1>
          <p className="mt-1 text-sm text-neutral-400">
            {rede.isMaster
              ? (rede.franquiaSelecionadaNome
                  ? `Categorias de ${rede.franquiaSelecionadaNome}. Preços e regras são definidos pela franquia.`
                  : 'Selecione uma franquia na barra abaixo para criar ou editar categorias.')
              : 'Gerencie as categorias e a precificação da sua operação.'}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            onClick={() => navigate('/categorias/progressao')}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:border-[#0055FF] hover:bg-neutral-800"
          >
            <TrendingUp size={15} /> Progressão de motoristas
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
          >
            <Download size={15} /> Exportar
          </button>
          <button
            onClick={handleNovaCategoria}
            title={precisaFranquia ? 'Selecione uma franquia na barra Visualização da Rede' : undefined}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"
          >
            <Plus size={16} /> Nova Categoria
          </button>
        </div>
      </div>

      <RedeVisaoBar />

      {precisaFranquia && <AvisoFranquiaObrigatoria />}

      {loadError && (
        <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3.5 text-sm text-red-300">
          {loadError}
        </div>
      )}

      {/* FILTROS — logo abaixo do título, padrão do sistema */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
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

          <div className="flex flex-wrap items-center justify-between gap-3">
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

            <div className="flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-950 p-1">
              <button
                type="button"
                onClick={() => trocarView('lista')}
                aria-pressed={view === 'lista'}
                title="Ver em lista"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${view === 'lista' ? 'bg-[#0055FF] text-white' : 'text-neutral-400 hover:text-white'}`}
              >
                <List size={14} /> Lista
              </button>
              <button
                type="button"
                onClick={() => trocarView('cards')}
                aria-pressed={view === 'cards'}
                title="Ver em cards"
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${view === 'cards' ? 'bg-[#0055FF] text-white' : 'text-neutral-400 hover:text-white'}`}
              >
                <LayoutGrid size={14} /> Cards
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([
          { filtro: 'Todas' as StatusFilter, label: 'Total', valor: vivas.length, cor: '#3C82FF', valorCls: 'text-white', icon: <Layers size={14} /> },
          { filtro: 'Ativas' as StatusFilter, label: 'Ativas', valor: vivas.filter((item) => item.active).length, cor: '#22C55E', valorCls: 'text-emerald-300', icon: <CheckCircle2 size={14} /> },
          { filtro: 'Inativas' as StatusFilter, label: 'Inativas', valor: vivas.filter((item) => !item.active).length, cor: '#F59E0B', valorCls: 'text-amber-300', icon: <CircleSlash size={14} /> },
          { filtro: 'Arquivadas' as StatusFilter, label: 'Arquivadas', valor: arquivadasList.length, cor: '#A3A3A3', valorCls: 'text-neutral-300', icon: <Archive size={14} /> },
        ]).map((card) => {
          const ativo = statusFilter === card.filtro;
          return (
            <button
              key={card.filtro}
              type="button"
              onClick={() => setStatusFilter(card.filtro)}
              aria-pressed={ativo}
              className={`group flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-150 ${ativo ? 'border-neutral-600 bg-neutral-800/60' : 'border-neutral-800 bg-neutral-900 hover:border-neutral-700'}`}
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${card.cor}1A`, color: card.cor }}
              >
                {card.icon}
              </span>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-500">{card.label}</p>
                <p className={`text-xl font-bold leading-tight ${card.valorCls}`}>{card.valor}</p>
              </div>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-12 text-center text-neutral-500">Carregando categorias...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-12 text-center text-neutral-400">Nenhuma categoria encontrada.</div>
      ) : view === 'lista' ? (
        <div className="overflow-x-auto rounded-2xl border border-neutral-800 bg-neutral-950">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 text-left text-[11px] font-medium uppercase tracking-wider text-neutral-500">
                <th className="px-5 py-3.5 font-medium">Categoria</th>
                <th className="px-5 py-3.5 font-medium">Serviço / Veículo</th>
                <th className="px-5 py-3.5 font-medium text-right">Precificação</th>
                <th className="px-5 py-3.5 font-medium text-right">Inclusos</th>
                <th className="px-5 py-3.5 font-medium">Criada em</th>
                <th className="px-5 py-3.5 font-medium">Status</th>
                <th className="px-5 py-3.5 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/60">
              {filtered.map((category) => (
                <tr key={category.id} className="transition-colors hover:bg-neutral-900/50">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 text-neutral-600">
                        {category.imageUrl ? (
                          <img src={category.imageUrl} alt={category.name} className="h-full w-full object-cover" />
                        ) : (
                          <Layers size={16} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-white">{category.name}</div>
                        {category.description && (
                          <div className="max-w-[280px] truncate text-xs text-neutral-500">{category.description}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4">
                    <div className="text-neutral-200">{SERVICE_TYPE_LABEL[category.serviceType] ?? category.serviceType}</div>
                    <div className="text-xs text-neutral-500">{category.vehicleType ?? 'Carro'}</div>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-right">
                    <div className="font-semibold tabular-nums text-white">
                      {brl(category.baseFare)} <span className="text-xs font-normal text-neutral-500">base</span>
                    </div>
                    <div className="text-xs tabular-nums text-neutral-500">
                      {brl(category.pricePerKm)}/km · {brl(category.pricePerMinute)}/min · mín {brl(category.minimumFare)}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-right text-xs tabular-nums text-neutral-400">
                    <div>{category.includedDistanceKm ?? 0} km</div>
                    <div>{category.includedTimeMinutes ?? 0} min</div>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-neutral-400">{dataBR(category.createdAt)}</td>
                  <td className="px-5 py-4">{renderStatusBadge(category)}</td>
                  <td className="px-5 py-4 text-right">{renderAcoes(category)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((category) => {
            const accent = arquivadas ? '#A3A3A3' : category.active ? '#22C55E' : '#F59E0B';
            return (
            <div
              key={category.id}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 transition-all duration-200 hover:-translate-y-1 hover:border-neutral-600 hover:shadow-xl hover:shadow-black/40"
            >
              {/* efeito: linha de destaque no topo + brilho difuso no canto */}
              <span
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] opacity-60 transition-opacity duration-200 group-hover:opacity-100"
                style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
              />
              <span
                className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-30"
                style={{ background: accent }}
              />

              <div className="relative flex items-start gap-3 border-b border-neutral-800/70 p-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950 text-neutral-600">
                  {category.imageUrl ? (
                    <img
                      src={category.imageUrl}
                      alt={category.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                    />
                  ) : (
                    <ImageOff size={16} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-bold text-white">{category.name}</h3>
                  <p className="truncate text-[11px] text-neutral-500">
                    {SERVICE_TYPE_LABEL[category.serviceType] ?? category.serviceType} · {category.vehicleType ?? 'Carro'}
                  </p>
                </div>
                {renderStatusBadge(category)}
              </div>

              <div className="relative flex flex-1 flex-col gap-2.5 p-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-lg font-bold tabular-nums text-white">{brl(category.baseFare)}</span>
                  <span className="text-[11px] text-neutral-500">tarifa base</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center">
                  {[
                    { label: 'por km', valor: brl(category.pricePerKm) },
                    { label: 'por min', valor: brl(category.pricePerMinute) },
                    { label: 'mínimo', valor: brl(category.minimumFare) },
                  ].map((item) => (
                    <div key={item.label} className="rounded-md bg-neutral-950/70 px-1.5 py-1.5">
                      <p className="text-[9px] uppercase tracking-wide text-neutral-500">{item.label}</p>
                      <p className="text-xs font-semibold tabular-nums text-neutral-200">{item.valor}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-neutral-800/70 pt-2.5 text-[11px] text-neutral-500">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Clock size={11} className="shrink-0" />
                    {category.includedDistanceKm ?? 0} km · {category.includedTimeMinutes ?? 0} min · {dataBR(category.createdAt)}
                  </span>
                  {renderAcoes(category)}
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Categorias;
