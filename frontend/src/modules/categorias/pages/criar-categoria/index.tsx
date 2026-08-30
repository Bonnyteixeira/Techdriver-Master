import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle, AlertCircle } from 'lucide-react';
import { CategoryForm, CategoryFormValues } from '../CategoriaForm';
import { serviceCategoriesService } from '../../../../services/service-categories.service';
import { useRedeVisao } from '../../../../contexts/RedeVisaoContext';
import RedeVisaoBar from '../../../../components/RedeVisaoBar';
import { useToast } from '../../../../components/ui/toast';

const CriarCategoria: React.FC = () => {
  const navigate = useNavigate();
  // tenantId efetivo: franqueado = a própria franquia; Matriz = a franquia
  // selecionada na barra "Visualização da Rede" (ou undefined = toda a rede).
  const rede = useRedeVisao();
  const { toast } = useToast();
  const tenantId = rede.tenantId;
  const [saved, setSaved] = useState<{ name: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // A Matriz precisa escolher PARA QUAL franquia está criando a categoria —
  // categoria é configuração comercial de uma unidade, não da rede.
  const matrizSemFranquia = rede.isMaster && !tenantId;

  const handleSubmit = async (form: CategoryFormValues) => {
    setErro(null);
    if (matrizSemFranquia) {
      const msg = 'Selecione a franquia na barra "Visualização da Rede" acima antes de criar a categoria.';
      setErro(msg);
      toast({ variant: 'warning', title: 'Franquia não selecionada', description: msg });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    try {
      const criada = await serviceCategoriesService.create({ ...form, tenantId });
      const nome = criada?.name ?? form.name;
      setSaved({ name: nome });
      toast({ variant: 'success', title: 'Categoria criada', description: `“${nome}” foi salva com sucesso.` });
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (e: any) {
      // O botão "Salvar" fica no fim de um formulário longo — sem o scroll +
      // toast o usuário clicava, tomava 403/erro e não via nada acontecer.
      const msg = e?.response?.status === 413
        ? 'A imagem da categoria é muito grande. Use uma imagem de até 6 MB e tente novamente.'
        : e?.response?.data?.message ?? 'Não foi possível salvar a categoria. Tente novamente.';
      setErro(msg);
      toast({ variant: 'destructive', title: 'Não foi possível salvar', description: msg });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (saved) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 py-16 px-8 text-center">
          <CheckCircle size={56} className="text-emerald-400" />
          <h2 className="text-2xl font-bold text-white">Categoria &ldquo;{saved.name}&rdquo; criada com sucesso!</h2>
          <p className="text-neutral-300 text-sm max-w-md">
            {rede.franquiaSelecionadaNome
              ? `Já está disponível para ${rede.franquiaSelecionadaNome} e conta para a ativação operacional da franquia.`
              : 'A nova categoria já está disponível na sua operação.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => navigate('/categorias')}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition"
            >
              Ver categorias
            </button>
            <button
              onClick={() => { setSaved(null); setErro(null); }}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-neutral-200 hover:bg-neutral-800 transition"
            >
              Criar outra categoria
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5 text-white max-w-4xl mx-auto">
      <button
        onClick={() => navigate(-1)}
        className="px-3.5 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <RedeVisaoBar />

      <div>
        <h1 className="text-2xl font-bold">Nova Categoria</h1>
        <p className="text-neutral-400 text-sm mt-1">Cadastre uma nova categoria com precificação, imagem e regras operacionais.</p>
      </div>

      {matrizSemFranquia && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-800/40 bg-amber-950/20 p-4 text-sm text-amber-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>Você está com <strong>Toda a Rede</strong> selecionado. Escolha uma franquia específica na barra acima — categorias e preços são configuração de cada unidade.</span>
        </div>
      )}

      {erro && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-800/40 bg-red-950/20 p-4 text-sm text-red-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      <CategoryForm
        onSubmit={handleSubmit}
        onCancel={() => navigate('/categorias')}
        submitLabel="Salvar Categoria"
      />
    </div>
  );
};

export default CriarCategoria;
