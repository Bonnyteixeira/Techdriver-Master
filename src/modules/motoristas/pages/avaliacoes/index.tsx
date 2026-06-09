import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Star, TrendingDown, RefreshCw } from "lucide-react";
import { listarMotoristas, type Motorista } from "../../../../services/motoristas.service";
import { listarAvaliacoes, type Rating } from "../../../../services/ratings.service";

const LIMITE_MINIMO = 3.0;

const Stars = ({ value, size = 14 }: { value: number; size?: number }) => (
  <div className="flex items-center gap-0.5">
    {[1, 2, 3, 4, 5].map((i) => (
      <Star
        key={i}
        size={size}
        className={i <= Math.round(value) ? "text-amber-400 fill-amber-400" : "text-neutral-700 fill-neutral-700"}
      />
    ))}
  </div>
);

interface MotoristaComAvaliacao {
  motorista: Motorista;
  media: number;
  ultimasAvaliacoes: number[];
}

const Avaliacoes = () => {
  const navigate = useNavigate();

  const [dados, setDados] = useState<MotoristaComAvaliacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    async function carregar() {
      setLoading(true);
      setErro("");
      try {
        const [motoristasResult, avaliacoesResult] = await Promise.all([
          listarMotoristas({ status: "ATIVO", limit: 100 }),
          listarAvaliacoes({ target: "DRIVER", limit: 200 }),
        ]);

        const motoristas = motoristasResult.data;
        const avaliacoes = avaliacoesResult.data;

        const agrupado: MotoristaComAvaliacao[] = motoristas.map((m) => {
          const desteMotorista = avaliacoes
            .filter((a: Rating) => a.toUserId === m.id)
            .sort((a: Rating, b: Rating) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

          const media =
            desteMotorista.length > 0
              ? desteMotorista.reduce((acc: number, r: Rating) => acc + r.score, 0) / desteMotorista.length
              : m.avaliacao ?? 0;

          const ultimasAvaliacoes = desteMotorista.slice(0, 5).map((r: Rating) => r.score);

          return { motorista: m, media, ultimasAvaliacoes };
        });

        agrupado.sort((a, b) => b.media - a.media);
        setDados(agrupado);
      } catch {
        setErro("Não foi possível carregar as avaliações. Verifique a conexão com o backend.");
      } finally {
        setLoading(false);
      }
    }
    carregar();
  }, []);

  const abaixoDoLimite = dados.filter((d) => d.media < LIMITE_MINIMO);
  const mediaPlataforma =
    dados.length > 0
      ? (dados.reduce((acc, d) => acc + d.media, 0) / dados.length).toFixed(2)
      : "—";

  return (
    <div className="p-8 text-white">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} /> <span className="text-sm font-medium">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold text-white mb-2">Avaliações de Motoristas</h1>
      <p className="text-neutral-400 text-sm mb-6">
        Escala de 1 a 5 estrelas. Motoristas abaixo de {LIMITE_MINIMO.toFixed(1)}★ podem sofrer restrições conforme RN-021.
      </p>

      {erro && (
        <div className="mb-4 px-4 py-3 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-sm">
          {erro}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Média da Plataforma</p>
          <p className="text-3xl font-bold text-amber-400">★ {mediaPlataforma}</p>
          <p className="text-xs text-neutral-500 mt-1">Todos os motoristas ativos</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Motoristas Avaliados</p>
          <p className="text-3xl font-bold text-white">
            {loading ? <RefreshCw size={20} className="animate-spin text-neutral-500" /> : dados.length}
          </p>
          <p className="text-xs text-neutral-500 mt-1">Com corridas concluídas</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Abaixo do Limite</p>
          <p className="text-3xl font-bold text-red-400">{abaixoDoLimite.length}</p>
          <p className="text-xs text-neutral-500 mt-1">Média {"<"} {LIMITE_MINIMO.toFixed(1)}★ (RN-021)</p>
        </div>
      </div>

      {/* Alert */}
      {abaixoDoLimite.length > 0 && (
        <div className="flex items-start gap-3 p-4 bg-red-900/20 border border-red-800/40 rounded-xl mb-6">
          <TrendingDown size={18} className="text-red-400 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-red-300 text-sm font-semibold">Motoristas com avaliação crítica</p>
            <p className="text-red-200/70 text-xs mt-0.5">
              {abaixoDoLimite.map((d) => d.motorista.nome).join(", ")} — média abaixo de {LIMITE_MINIMO.toFixed(1)}★.
              Conforme RN-021, estes motoristas podem ter restrições de corridas.
            </p>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Motorista</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Corridas</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Média Geral</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Últimas 5</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Situação</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-neutral-500">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw size={14} className="animate-spin" /> Carregando avaliações...
                  </div>
                </td>
              </tr>
            ) : dados.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-neutral-500">
                  Nenhum motorista com avaliações encontrado.
                </td>
              </tr>
            ) : dados.map(({ motorista: m, media, ultimasAvaliacoes }) => {
              const critico = media > 0 && media < LIMITE_MINIMO;
              return (
                <tr
                  key={m.id}
                  className={`border-b border-neutral-800/50 transition-colors ${critico ? "bg-red-900/10 hover:bg-red-900/20" : "hover:bg-neutral-800/30"}`}
                >
                  <td className="px-4 py-3 font-medium text-white">{m.nome}</td>
                  <td className="px-4 py-3 text-neutral-300 text-xs">{m.cidade}/{m.estado}</td>
                  <td className="px-4 py-3 text-neutral-300">{(m.totalCorridas ?? 0).toLocaleString("pt-BR")}</td>
                  <td className="px-4 py-3">
                    {media > 0 ? (
                      <div className="flex items-center gap-2">
                        <Stars value={media} />
                        <span className={`text-sm font-bold ${critico ? "text-red-400" : "text-amber-400"}`}>
                          {media.toFixed(1)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-neutral-600 text-xs">Sem avaliações</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {ultimasAvaliacoes.length > 0 ? (
                      <div className="flex items-center gap-1">
                        {ultimasAvaliacoes.map((v, i) => (
                          <Star
                            key={i}
                            size={10}
                            className={v >= 4 ? "text-amber-400 fill-amber-400" : v === 3 ? "text-amber-700 fill-amber-700" : "text-red-500 fill-red-500"}
                          />
                        ))}
                      </div>
                    ) : (
                      <span className="text-neutral-600 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {media === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border text-neutral-400 bg-neutral-800 border-neutral-700">Sem dados</span>
                    ) : critico ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border text-red-400 bg-red-900/30 border-red-800/50">Em risco</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border text-emerald-400 bg-emerald-900/30 border-emerald-800/50">Regular</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Avaliacoes;
