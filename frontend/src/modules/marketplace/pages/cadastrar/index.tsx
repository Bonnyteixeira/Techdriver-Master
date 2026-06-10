import { useState } from "react";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

const CadastrarParceiro = () => {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    nome: "", categoria: "", cnpj: "", contato: "", email: "", cidade: "", descricao: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = () => {
    if (!form.nome || !form.categoria) return;
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Cadastrar Parceiro</h1>
        <p className="text-neutral-400 text-sm mt-1">Novo parceiro no marketplace — doc/17 §Fase 7</p>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 max-w-2xl space-y-5">

        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Nome do Parceiro *</label>
            <input
              name="nome" value={form.nome} onChange={handleChange}
              placeholder="Ex: AutoCenter Silva"
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Categoria *</label>
            <select
              name="categoria" value={form.categoria} onChange={handleChange}
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            >
              <option value="">Selecione...</option>
              <option value="OFICINA">Oficina</option>
              <option value="LAVA_RAPIDO">Lava Rápido</option>
              <option value="SEGURADORA">Seguradora</option>
              <option value="RASTREADOR">Rastreador</option>
              <option value="PECAS_AUTOMOTIVAS">Peças Automotivas</option>
              <option value="BENEFICIOS_MOTORISTA">Benefícios para Motorista</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">CNPJ</label>
            <input
              name="cnpj" value={form.cnpj} onChange={handleChange}
              placeholder="00.000.000/0000-00"
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Cidade</label>
            <input
              name="cidade" value={form.cidade} onChange={handleChange}
              placeholder="Ex: São Paulo"
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Telefone de Contato</label>
            <input
              name="contato" value={form.contato} onChange={handleChange}
              placeholder="(11) 9 8800-0000"
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">E-mail</label>
            <input
              name="email" value={form.email} onChange={handleChange}
              placeholder="parceiro@email.com"
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 font-medium">Descrição / Observações</label>
          <textarea
            name="descricao" value={form.descricao} onChange={handleChange}
            rows={3}
            placeholder="Descreva os serviços e condições do parceiro..."
            className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF] resize-none"
          />
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={handleSave}
            className="px-6 py-2.5 bg-[#0055FF] text-white text-sm font-semibold rounded-xl border border-[#0047DD] hover:bg-[#1A6BFF] transition-all shadow-[0_0_12px_#3C82FF44]"
          >
            Cadastrar Parceiro
          </button>
          {saved && (
            <span className="flex items-center gap-1.5 text-emerald-400 text-sm font-medium">
              <CheckCircle size={16} /> Parceiro cadastrado com sucesso!
            </span>
          )}
        </div>

        <p className="text-xs text-neutral-600">
          Status inicial: PENDENTE — ativação manual necessária. RN-MKT-001.
        </p>
      </div>
    </div>
  );
};

export default CadastrarParceiro;
