import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle } from "lucide-react";

const tiposServico = ["ECONÔMICO", "EXECUTIVO", "PREMIUM", "MOTOTÁXI", "ENTREGA"];

const CriarCategoria: React.FC = () => {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    nome: "",
    tipo: "",
    descricao: "",
    icone: "",
    capacidadePassageiros: "4",
    ativo: true,
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => { setSaved(false); navigate("/categorias"); }, 2200);
  };

  const isValid = form.nome.trim() && form.tipo;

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
    <div className="p-6 space-y-6 text-white max-w-xl">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Criar Categoria</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Adicione uma nova categoria de serviço à plataforma.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Nome *</label>
          <input
            name="nome"
            value={form.nome}
            onChange={handleChange}
            placeholder="Ex: TechDriver Econômico"
            required
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Tipo de Serviço *</label>
          <select
            name="tipo"
            value={form.tipo}
            onChange={handleChange}
            required
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
          >
            <option value="">Selecione o tipo</option>
            {tiposServico.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Capacidade de Passageiros</label>
          <input
            name="capacidadePassageiros"
            value={form.capacidadePassageiros}
            onChange={handleChange}
            type="number"
            min="1"
            max="15"
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors w-24"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Ícone (nome Lucide ou emoji)</label>
          <input
            name="icone"
            value={form.icone}
            onChange={handleChange}
            placeholder="Ex: Car, 🚗"
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Descrição</label>
          <textarea
            name="descricao"
            value={form.descricao}
            onChange={handleChange}
            rows={3}
            placeholder="Descreva as características desta categoria..."
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors resize-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <label className="text-sm text-neutral-300">Ativar imediatamente</label>
          <button
            type="button"
            onClick={() => setForm((p) => ({ ...p, ativo: !p.ativo }))}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.ativo ? "bg-[#0055FF]" : "bg-neutral-700"}`}
          >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.ativo ? "translate-x-6" : "translate-x-1"}`} />
          </button>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={!isValid}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            Criar Categoria
          </button>
          <button
            type="button"
            onClick={() => navigate("/categorias")}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition-all"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
};

export default CriarCategoria;
