import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle } from "lucide-react";

const estados = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

const CadastroFranquia: React.FC = () => {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    razaoSocial: "",
    nomeFantasia: "",
    cnpj: "",
    responsavel: "",
    telefone: "",
    email: "",
    cidade: "",
    estado: "",
    pais: "Brasil",
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const formatCNPJ = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 14);
    return digits
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  };

  const formatPhone = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 11);
    if (digits.length <= 10)
      return digits.replace(/^(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3");
    return digits.replace(/^(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
  };

  const handleCNPJ = (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, cnpj: formatCNPJ(e.target.value) }));

  const handlePhone = (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, telefone: formatPhone(e.target.value) }));

  const isValid =
    form.razaoSocial.trim() &&
    form.nomeFantasia.trim() &&
    form.cnpj.length >= 18 &&
    form.responsavel.trim() &&
    form.telefone.length >= 14 &&
    form.email.includes("@") &&
    form.cidade.trim() &&
    form.estado;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => { setSaved(false); navigate("/expansao-vendas/franquias"); }, 2500);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={56} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Franquia cadastrada!</h2>
        <p className="text-neutral-400 text-sm">
          A franquia foi criada com status PENDENTE e aguarda aprovação.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-xl hover:bg-neutral-700 transition-all text-sm font-medium"
        >
          <ArrowLeft size={16} /> Voltar
        </button>
      </div>

      <div>
        <h2 className="text-2xl font-bold text-white">Cadastro de Franquia</h2>
        <p className="text-neutral-400 text-sm mt-1">
          Ao cadastrar, o status inicial é <strong className="text-amber-400">PENDENTE</strong>.
          A franquia precisará ser aprovada pelo MASTER_ADMIN antes de operar.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Razão Social *
            </label>
            <input
              name="razaoSocial"
              value={form.razaoSocial}
              onChange={handleChange}
              placeholder="Ex: Mobilidade Catanduva Ltda"
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Nome Fantasia *
            </label>
            <input
              name="nomeFantasia"
              value={form.nomeFantasia}
              onChange={handleChange}
              placeholder="Ex: TechDriver Catanduva"
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              CNPJ *
            </label>
            <input
              value={form.cnpj}
              onChange={handleCNPJ}
              placeholder="00.000.000/0000-00"
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors font-mono"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Responsável *
            </label>
            <input
              name="responsavel"
              value={form.responsavel}
              onChange={handleChange}
              placeholder="Nome completo do responsável"
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Telefone *
            </label>
            <input
              value={form.telefone}
              onChange={handlePhone}
              placeholder="(17) 99999-9999"
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              E-mail *
            </label>
            <input
              name="email"
              value={form.email}
              onChange={handleChange}
              type="email"
              placeholder="contato@franquia.com.br"
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Cidade *
            </label>
            <input
              name="cidade"
              value={form.cidade}
              onChange={handleChange}
              placeholder="Ex: Catanduva"
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Estado *
            </label>
            <select
              name="estado"
              value={form.estado}
              onChange={handleChange}
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
            >
              <option value="">Selecione</option>
              {estados.map((uf) => (
                <option key={uf} value={uf}>{uf}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 text-xs text-neutral-400">
          <strong className="text-neutral-300">RN-FRQ-001:</strong> Toda franquia deve possuir
          um tenant ativo. O tenant será criado automaticamente após aprovação pelo MASTER_ADMIN.
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={!isValid}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            Cadastrar Franquia
          </button>
          <button
            type="button"
            onClick={() => navigate("/expansao-vendas/franquias")}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition-all"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
};

export default CadastroFranquia;
