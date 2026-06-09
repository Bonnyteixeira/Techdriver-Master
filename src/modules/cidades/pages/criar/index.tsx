import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, CheckCircle } from "lucide-react";

const tiposOperacao = ["PRÓPRIA", "FRANQUIA", "WHITE_LABEL"];

const estados = [
  "AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS",
  "MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC",
  "SP","SE","TO",
];

const CriarCidade: React.FC = () => {
  const navigate = useNavigate();
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({
    nome: "",
    estado: "",
    pais: "Brasil",
    tipo: "",
    tenantId: "",
    raioAtendimentoKm: "",
    observacoes: "",
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      navigate("/cidades");
    }, 2500);
  };

  const isValid =
    form.nome.trim() &&
    form.estado &&
    form.tipo &&
    form.tenantId.trim();

  if (submitted) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={56} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Cidade criada com sucesso!</h2>
        <p className="text-neutral-400 text-sm">
          A cidade foi vinculada ao tenant e já está disponível no aplicativo.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <MapPin size={22} className="text-[#0055FF]" />
        <h2 className="text-xl font-bold text-white">Criar Nova Cidade</h2>
      </div>

      <p className="text-neutral-400 text-sm">
        Ao cadastrar uma nova cidade, o sistema vincula automaticamente o tenant,
        disponibiliza a cidade no aplicativo e aplica as configurações padrão da operação.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Nome da Cidade *
            </label>
            <input
              name="nome"
              value={form.nome}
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
              <option value="">Selecione o estado</option>
              {estados.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              País
            </label>
            <input
              name="pais"
              value={form.pais}
              onChange={handleChange}
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Tipo de Operação *
            </label>
            <select
              name="tipo"
              value={form.tipo}
              onChange={handleChange}
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
            >
              <option value="">Selecione o tipo</option>
              {tiposOperacao.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Tenant ID *
            </label>
            <input
              name="tenantId"
              value={form.tenantId}
              onChange={handleChange}
              placeholder="Ex: T-007"
              required
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors font-mono"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
              Raio de Atendimento (km)
            </label>
            <input
              name="raioAtendimentoKm"
              value={form.raioAtendimentoKm}
              onChange={handleChange}
              placeholder="Ex: 30"
              type="number"
              min="1"
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
            Observações
          </label>
          <textarea
            name="observacoes"
            value={form.observacoes}
            onChange={handleChange}
            rows={3}
            placeholder="Informações adicionais sobre a operação..."
            className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors resize-none"
          />
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 text-xs text-neutral-400">
          <strong className="text-neutral-300">RN-004:</strong> Ao criar esta cidade, o sistema
          irá automaticamente gerar o tenant vinculado, as configurações padrão e disponibilizar
          a cidade no aplicativo para seleção pelo usuário.
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={!isValid}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            Criar Cidade
          </button>
          <button
            type="button"
            onClick={() => navigate("/cidades")}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition-all"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
};

export default CriarCidade;
