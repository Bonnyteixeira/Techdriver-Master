import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, CheckCircle } from "lucide-react";

const cidadesMock = [
  { id: "C-001", nome: "Catanduva", uf: "SP", tipo: "FRANQUIA", tenant: "T-001", status: "ATIVA", raio: 25 },
  { id: "C-002", nome: "Araraquara", uf: "SP", tipo: "FRANQUIA", tenant: "T-002", status: "ATIVA", raio: 30 },
  { id: "C-003", nome: "Ribeirão Preto", uf: "SP", tipo: "PRÓPRIA", tenant: "T-003", status: "ATIVA", raio: 50 },
  { id: "C-004", nome: "São José do Rio Preto", uf: "SP", tipo: "PRÓPRIA", tenant: "T-004", status: "ATIVA", raio: 40 },
  { id: "C-005", nome: "Campinas", uf: "SP", tipo: "WHITE_LABEL", tenant: "T-005", status: "SUSPENSA", raio: 60 },
];

type Cidade = typeof cidadesMock[0];

const EditarCidade: React.FC = () => {
  const navigate = useNavigate();
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<Cidade | null>(null);
  const [form, setForm] = useState({ nome: "", uf: "", raio: "" });
  const [saved, setSaved] = useState(false);

  const filtradas = cidadesMock.filter(
    (c) =>
      c.nome.toLowerCase().includes(busca.toLowerCase()) ||
      c.id.toLowerCase().includes(busca.toLowerCase())
  );

  const handleSelect = (cidade: Cidade) => {
    setSelecionada(cidade);
    setForm({ nome: cidade.nome, uf: cidade.uf, raio: String(cidade.raio) });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      navigate("/cidades");
    }, 2000);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={56} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Alterações salvas!</h2>
        <p className="text-neutral-400 text-sm">Os dados da cidade foram atualizados.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-xl font-bold text-white">Editar Cidade</h2>

      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-3 text-neutral-500" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome ou ID..."
          className="w-full bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
        />
      </div>

      {!selecionada ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
                <th className="px-5 py-3 text-left">Cidade</th>
                <th className="px-5 py-3 text-left">UF</th>
                <th className="px-5 py-3 text-left">Tipo</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-left"></th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-neutral-800/50 hover:bg-neutral-800/40 transition-colors"
                >
                  <td className="px-5 py-3 text-white font-medium">{c.nome}</td>
                  <td className="px-5 py-3 text-neutral-300">{c.uf}</td>
                  <td className="px-5 py-3">
                    <span className="text-xs text-neutral-400">{c.tipo}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        c.status === "ATIVA"
                          ? "bg-emerald-900/50 text-emerald-400"
                          : "bg-red-900/50 text-red-400"
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <button
                      onClick={() => handleSelect(c)}
                      className="text-xs px-3 py-1 rounded bg-[#0055FF] text-white hover:bg-[#1A6BFF] transition-colors"
                    >
                      Selecionar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <form onSubmit={handleSave} className="flex flex-col gap-5 max-w-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm text-neutral-400">
              Editando: <span className="text-white font-semibold">{selecionada.nome}</span> ({selecionada.id})
            </p>
            <button
              type="button"
              onClick={() => setSelecionada(null)}
              className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors underline"
            >
              Trocar cidade
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Nome</label>
            <input
              value={form.nome}
              onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))}
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Estado (UF)</label>
            <input
              value={form.uf}
              onChange={(e) => setForm((p) => ({ ...p, uf: e.target.value }))}
              maxLength={2}
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors uppercase w-20"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Raio de Atendimento (km)</label>
            <input
              value={form.raio}
              onChange={(e) => setForm((p) => ({ ...p, raio: e.target.value }))}
              type="number"
              min="1"
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors w-32"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] transition-all"
            >
              Salvar Alterações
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
      )}
    </div>
  );
};

export default EditarCidade;
