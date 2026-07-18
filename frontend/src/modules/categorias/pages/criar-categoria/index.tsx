import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle } from 'lucide-react';
import { CategoryForm, CategoryFormValues } from '../CategoriaForm';
import { serviceCategoriesService } from '../../../../services/service-categories.service';
import { useAuth } from '../../../../contexts/AuthContext';

const CriarCategoria: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (form: CategoryFormValues) => {
    await serviceCategoriesService.create({ ...form, tenantId });
    setSaved(true);
    setTimeout(() => navigate('/categorias'), 1400);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Categoria criada com sucesso!</h2>
        <p className="text-neutral-400 text-sm">A nova categoria já está disponível na plataforma.</p>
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

      <div>
        <h1 className="text-2xl font-bold">Nova Categoria</h1>
        <p className="text-neutral-400 text-sm mt-1">Cadastre uma nova categoria com precificação, imagem e regras operacionais.</p>
      </div>

      <CategoryForm
        onSubmit={handleSubmit}
        onCancel={() => navigate('/categorias')}
        submitLabel="Salvar Categoria"
      />
    </div>
  );
};

export default CriarCategoria;
