import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, RefreshCw, Wifi, MapPin, Star, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { listarMotoristas, type Motorista } from "../../../../services/motoristas.service";

const AguardandoCorrida = () => {
  const navigate = useNavigate();
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(new Date());

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await listarMotoristas({ status: "ATIVO", limit: 100 });
      setMotoristas(data.filter(m => m.onlineStatus === "ONLINE"));
      setUltimaAtualizacao(new Date());
    } catch {
      setErro("Falha ao carregar motoristas online.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregar();
    const interval = setInterval(carregar, 30_000);
    return () => clearInterval(interval);
  }, [carregar]);

  const filtrados = motoristas.filter(m =>
    !busca || m.nome.toLowerCase().includes(busca.toLowerCase()) ||
    m.cidade.toLowerCase().includes(busca.toLowerCase())
  );

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all">
        <ArrowLeft size={20} /> Voltar
      </button>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Aguardando Corrida</h1>
          <p className="text-neutral-400 text-sm mt-1">
            Motoristas online disponíveis • Atualizado às {ultimaAtualizacao.toLocaleTimeString("pt-BR", { timeStyle: "short" })}
          </p>
        </div>
        <button onClick={carregar} disabled={loading} className="flex items-center gap-2 px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition disabled:opacity-40">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </div>

      {erro && <div className="mb-4 px-4 py-3 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-sm">{erro}</div>}

      {/* KPI */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Online Agora</p>
          <p className="text-3xl font-bold text-green-400">{loading ? "—" : filtrados.length}</p>
          <p className="text-xs text-neutral-500 mt-1">Aguardando corrida</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Avaliação Média</p>
          <p className="text-3xl font-bold text-amber-400">
            {loading || motoristas.length === 0 ? "—" : (motoristas.reduce((s, m) => s + (m.avaliacao || 0), 0) / motoristas.length).toFixed(2)}
          </p>
          <p className="text-xs text-neutral-500 mt-1">Todos os online</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Atualização</p>
          <p className="text-lg font-bold text-blue-400">30s</p>
          <p className="text-xs text-neutral-500 mt-1">Intervalo automático</p>
        </div>
      </div>

      <div className="mb-4 relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Filtrar por nome ou cidade..." className="bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500 w-72" />
      </div>

      {loading && motoristas.length === 0 ? (
        <div className="flex items-center justify-center py-20 text-neutral-500">
          <RefreshCw size={16} className="animate-spin mr-2" /> Carregando...
        </div>
      ) : filtrados.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-neutral-500">
          <Wifi size={32} className="mb-2 opacity-40" />
          <p>Nenhum motorista online no momento.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtrados.map(m => (
            <div key={m.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 hover:border-green-800/50 transition-all">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="font-semibold text-white">{m.nome}</p>
                  <p className="text-xs text-neutral-500 font-mono">{m.cpf}</p>
                </div>
                <span className="flex items-center gap-1.5 px-2 py-1 bg-green-900/30 border border-green-800/40 rounded-full text-xs text-green-400 font-semibold">
                  <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" /> Online
                </span>
              </div>
              <div className="space-y-1.5 text-sm">
                <div className="flex items-center gap-2 text-neutral-400">
                  <MapPin size={13} className="text-blue-400" />
                  <span>{m.cidade}, {m.estado}</span>
                </div>
                <div className="flex items-center gap-2 text-neutral-400">
                  <Star size={13} className="text-amber-400" />
                  <span>{m.avaliacao > 0 ? `${Number(m.avaliacao).toFixed(1)} estrelas` : "Sem avaliações"}</span>
                </div>
                <div className="text-xs text-neutral-500 pt-1">
                  {(m.totalCorridas ?? 0).toLocaleString("pt-BR")} corridas realizadas
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AguardandoCorrida;
