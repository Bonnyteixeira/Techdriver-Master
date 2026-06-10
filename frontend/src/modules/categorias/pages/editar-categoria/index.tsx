import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Search, CheckCircle } from "lucide-react";

const categoriasMock = [
  { id: "CAT-001", nome: "TechDriver Econômico", tipo: "ECONÔMICO", capacidade: 4, ativo: true },
  { id: "CAT-002", nome: "TechDriver Executivo", tipo: "EXECUTIVO", capacidade: 4, ativo: true },
  { id: "CAT-003", nome: "TechDriver Premium", tipo: "PREMIUM", capacidade: 4, ativo: true },
  { id: "CAT-004", nome: "TechDriver Mototáxi", tipo: "MOTOTÁXI", capacidade: 1, ativo: true },
  { id: "CAT-005", nome: "TechDriver Entrega", tipo: "ENTREGA", capacidade: 0, ativo: false },
];

type Cat = typeof categoriasMock[0];

const EditarCategoria: React.FC = () => {
  const navigate = useNavigate();
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<Cat | null>(null);
  const [form, setForm] = useState({ nome: "", capacidade: "", ativo: true });
  const [saved, setSaved] = useState(false);

  const filtradas = categoriasMock.filter(
    (c) =>
      c.nome.toLowerCase().includes(busca.toLowerCase()) ||
      c.tipo.toLowerCase().includes(busca.toLowerCase())
  );

  const handleSelect = (c: Cat) => {
    setSelecionada(c);
    setForm({ nome: c.nome, capacidade: String(c.capacidade), ativo: c.ativo });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => { setSaved(false); navigate("/categorias"); }, 2000);
  };

  if (saved) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Categoria atualizada!</h2>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 text-white">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm">
        <ArrowLeft size={16} /> Voltar
      </button>
      <h1 className="text-2xl font-bold">Editar Categoria</h1>

      <div className="relative max-w-md">
        <Search size={15} className="absolute left-3 top-3 text-neutral-500" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar categoria..."
          className="w-full bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
        />
      </div>

      {!selecionada ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
                <th className="px-5 py-3 text-left">Nome</th>
                <th className="px-5 py-3 text-left">Tipo</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-left"></th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/40 transition-colors">
                  <td className="px-5 py-3 text-white font-medium">{c.nome}</td>
                  <td className="px-5 py-3 text-neutral-400 text-xs">{c.tipo}</td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${c.ativo ? "bg-emerald-900/50 text-emerald-400" : "bg-neutral-700 text-neutral-400"}`}>
                      {c.ativo ? "ATIVO" : "INATIVO"}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <button onClick={() => handleSelect(c)} className="text-xs px-3 py-1 rounded bg-[#0055FF] text-white hover:bg-[#1A6BFF] transition-colors">
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <form onSubmit={handleSave} className="flex flex-col gap-4 max-w-md">
          <div className="flex justify-between items-center">
            <p className="text-sm text-neutral-400">Editando: <span className="text-white font-semibold">{selecionada.nome}</span></p>
            <button type="button" onClick={() => setSelecionada(null)} className="text-xs text-neutral-500 hover:text-neutral-300 underline">Trocar</button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Nome</label>
            <input value={form.nome} onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))}
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors" />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Capacidade de Passageiros</label>
            <input type="number" min="0" value={form.capacidade} onChange={(e) => setForm((p) => ({ ...p, capacidade: e.target.value }))}
              className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors w-24" />
          </div>

          <div className="flex items-center gap-3">
            <label className="text-sm text-neutral-300">Categoria ativa</label>
            <button type="button" onClick={() => setForm((p) => ({ ...p, ativo: !p.ativo }))}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.ativo ? "bg-[#0055FF]" : "bg-neutral-700"}`}>
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.ativo ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="submit" className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] transition-all">
              Salvar
            </button>
            <button type="button" onClick={() => navigate("/categorias")} className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition-all">
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default EditarCategoria;
