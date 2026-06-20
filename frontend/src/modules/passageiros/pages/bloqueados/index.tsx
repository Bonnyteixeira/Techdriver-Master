import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, RefreshCw, Search, CheckCircle2, ShieldOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { listarPassageiros, ativarPassageiro, type Passageiro } from "../../../../services/passageiros.service";
import { fmtDate } from "../../../../lib/utils";

const Bloqueados: React.FC = () => {
  const navigate = useNavigate();
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [desbloqueando, setDesbloqueando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await listarPassageiros({ status: "BLOQUEADO", limit: 100 });
      setPassageiros(data);
    } catch {
      setErro("Falha ao carregar passageiros bloqueados.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const desbloquear = async (id: string) => {
    setDesbloqueando(id);
    try {
      await ativarPassageiro(id);
      setPassageiros(prev => prev.filter(p => p.id !== id));
    } catch {
      alert("Erro ao desbloquear passageiro.");
    } finally {
      setDesbloqueando(null);
    }
  };

  const filtrados = passageiros.filter(p =>
    !busca || p.name.toLowerCase().includes(busca.toLowerCase()) ||
    p.email.toLowerCase().includes(busca.toLowerCase()) ||
    (p.cpf ?? "").includes(busca)
  );

  return (
    <div className="p-8 text-white space-y-6">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white transition-all">
        <ArrowLeft size={18} /> Voltar
      </button>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Passageiros Bloqueados</h2>
          <p className="text-neutral-400 text-sm mt-1">Controle de passageiros com acesso suspenso.</p>
        </div>
        <button onClick={carregar} disabled={loading} className="flex items-center gap-2 px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition disabled:opacity-40">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </div>

      {erro && <div className="px-4 py-3 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-sm">{erro}</div>}

      {/* KPI */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Bloqueados</p>
          <p className="text-3xl font-bold text-red-400">{loading ? "—" : passageiros.length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Com Motivo Registrado</p>
          <p className="text-3xl font-bold text-white">{loading ? "—" : passageiros.filter(p => p.blockReason).length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Filtro Ativo</p>
          <p className="text-lg font-semibold text-neutral-300">{busca || "Nenhum"}</p>
        </div>
      </div>

      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome, email ou CPF..." className="bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500 w-72" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Nome</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Email / CPF</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motivo do Bloqueio</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Desde</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500"><RefreshCw size={14} className="animate-spin inline mr-2" />Carregando...</td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">
                <ShieldOff size={24} className="inline mb-1 opacity-40" /><br />Nenhum passageiro bloqueado{busca ? " com esse filtro" : ""}.
              </td></tr>
            ) : filtrados.map(p => (
              <tr key={p.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-medium text-white">{p.name}</td>
                <td className="px-4 py-3">
                  <p className="text-neutral-300 text-xs">{p.email}</p>
                  <p className="text-neutral-500 text-xs font-mono">{p.cpf ?? "—"}</p>
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs max-w-xs">{p.blockReason ?? <span className="text-neutral-600 italic">Não informado</span>}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{fmtDate(p.updatedAt)}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => desbloquear(p.id)}
                    disabled={desbloqueando === p.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-green-900/30 text-green-400 border border-green-800/40 rounded-lg hover:bg-green-900/50 transition-all disabled:opacity-40"
                  >
                    <CheckCircle2 size={12} /> {desbloqueando === p.id ? "..." : "Desbloquear"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Bloqueados;
