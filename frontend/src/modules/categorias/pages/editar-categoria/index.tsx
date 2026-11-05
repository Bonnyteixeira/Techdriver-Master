import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, Trash2 } from 'lucide-react';
import { CategoryForm, CategoryFormValues } from '../CategoriaForm';
import { serviceCategoriesService, ServiceCategory } from '../../../../services/service-categories.service';
import { useRedeVisao } from '../../../../contexts/RedeVisaoContext';
import RedeVisaoBar from '../../../../components/RedeVisaoBar';
import { useToast } from '../../../../components/ui/toast';

const errText = (e: any, fallback: string) =>
  e?.response?.status === 413
    ? 'A imagem da categoria é muito grande. Use uma imagem de até 6 MB e tente novamente.'
    : e?.response?.data?.message ?? fallback;

const EditarCategoria: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const rede = useRedeVisao();
  const { toast } = useToast();
  const tenantId = rede.tenantId;
  const [category, setCategory] = useState<ServiceCategory | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>('');
  const [erro, setErro] = useState<string>('');

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      setLoading(true);
      const item = await serviceCategoriesService.get(id).catch(() => null);
      setCategory(item);
      setLoading(false);
    };
    void load();
  }, [id]);

  const mapToFormValues = (item: ServiceCategory): CategoryFormValues => ({
    name: item.name,
    description: item.description ?? '',
    serviceType: item.serviceType,
    vehicleType: item.vehicleType ?? 'CARRO',
    active: item.active,
    imageUrl: item.imageUrl ?? '',
    baseFare: item.baseFare,
    pricePerKm: item.pricePerKm,
    pricePerMinute: item.pricePerMinute,
    minimumFare: item.minimumFare,
    includedDistanceKm: item.includedDistanceKm ?? 0,
    includedTimeMinutes: item.includedTimeMinutes ?? 0,
    toleranceMinutes: item.toleranceMinutes ?? 0,
    waitFeePerMinute: item.waitFeePerMinute ?? 0,
    maxWaitMinutes: item.maxWaitMinutes ?? 0,
    cancellationFee: item.cancellationFee ?? 0,
    freeCancellationMinutes: item.freeCancellationMinutes ?? 0,
    allowsScheduling: item.allowsScheduling,
    allowsIntercity: item.allowsIntercity ?? false,
    allowsInterstate: item.allowsInterstate ?? false,
    requiresManualApproval: item.requiresManualApproval ?? false,
    maxPassengers: item.maxPassengers ?? null,
    maxLuggage: item.maxLuggage ?? null,
    allowsPets: item.allowsPets ?? false,
  });

  const handleSubmit = async (form: CategoryFormValues) => {
    if (!category || !id) return;
    setMessage(''); setErro('');
    setSaving(true);
    try {
      const updated = await serviceCategoriesService.update(id, { ...form, tenantId });
      setCategory(updated);
      setMessage('Categoria atualizada com sucesso.');
      toast({ variant: 'success', title: 'Categoria atualizada', description: `“${updated?.name ?? form.name}” foi salva com sucesso.` });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      // Botão de salvar fica no fim de um formulário longo — scroll + toast pra
      // o erro não passar despercebido.
      const msg = errText(e, 'Não foi possível salvar as alterações.');
      setErro(msg);
      toast({ variant: 'destructive', title: 'Não foi possível salvar', description: msg });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!category) return;
    setMessage(''); setErro('');
    setSaving(true);
    try {
      // CAT-06 — remove metadados antes do POST: com forbidNonWhitelisted no
      // backend, deixar createdAt/updatedAt/deletedAt no corpo dava 400.
      const { id: _id, createdAt: _c, updatedAt: _u, ...campos } = category as ServiceCategory & { deletedAt?: unknown };
      const { deletedAt: _d, ...limpo } = campos as Record<string, unknown>;
      await serviceCategoriesService.create({ ...limpo, name: `${category.name} • Cópia`, active: false, tenantId });
      setMessage('Categoria duplicada com sucesso.');
      toast({ variant: 'success', title: 'Categoria duplicada', description: `Cópia de “${category.name}” criada (inativa).` });
    } catch (e) {
      const msg = errText(e, 'Não foi possível duplicar a categoria.');
      setErro(msg);
      toast({ variant: 'destructive', title: 'Não foi possível duplicar', description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async () => {
    if (!category) return;
    setMessage(''); setErro('');
    setSaving(true);
    try {
      setCategory(await serviceCategoriesService.toggleActive(category.id));
    } catch (e) {
      setErro(errText(e, 'Não foi possível alterar o status.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!category || !window.confirm('Deseja excluir esta categoria?')) return;
    setErro('');
    setSaving(true);
    try {
      await serviceCategoriesService.remove(category.id);
      navigate('/categorias');
    } catch (e) {
      setErro(errText(e, 'Não foi possível excluir a categoria.'));
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-white">Carregando categoria...</div>;
  }

  if (!category) {
    return <div className="p-6 text-white">Categoria não encontrada.</div>;
  }

  return (
    <div className="p-6 space-y-5 text-white max-w-4xl mx-auto">
      <RedeVisaoBar />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Editar Categoria</h1>
          <p className="text-neutral-400 text-sm mt-1">Atualize os dados, imagem, precificação e regras da categoria.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate(-1)} className="rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm text-neutral-200 hover:bg-neutral-800 transition">
            Voltar
          </button>
          <button type="button" onClick={handleDuplicate} className="rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition inline-flex items-center gap-1.5">
            <Copy size={15} /> Duplicar Categoria
          </button>
          <button type="button" onClick={handleToggleActive} className="rounded-lg bg-neutral-800 px-3.5 py-2 text-sm text-white hover:bg-neutral-700 transition">
            {category.active ? 'Desativar Categoria' : 'Ativar Categoria'}
          </button>
          <button type="button" onClick={handleDelete} className="rounded-lg bg-red-900 px-3.5 py-2 text-sm text-red-100 hover:bg-red-800 transition inline-flex items-center gap-1.5">
            <Trash2 size={15} /> Excluir Categoria
          </button>
        </div>
      </div>

      {message && <div className="rounded-lg border border-emerald-700 bg-emerald-900/20 p-3.5 text-sm text-emerald-200">{message}</div>}
      {erro && <div className="rounded-lg border border-red-800/40 bg-red-950/20 p-3.5 text-sm text-red-300">{erro}</div>}

      <CategoryForm
        initialValue={mapToFormValues(category)}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/categorias')}
        submitLabel={saving ? 'Salvando...' : 'Salvar Alterações'}
      />
    </div>
  );
};

export default EditarCategoria;
