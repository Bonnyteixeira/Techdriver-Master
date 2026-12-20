import React, { useState } from "react";
import { useCarregamento } from "../../../../hooks/useCarregamento";
import { useNavigate } from "react-router-dom";
import { Search, TrendingUp } from "lucide-react";
import { MotoristasPageHeader, MotoristasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import AvisoFranquiaObrigatoria from "../../../../components/AvisoFranquiaObrigatoria";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import {
  MotoristaProgressaoLinha, msgErroApi, progressaoService, RequisitoCategoria, ROTULO_STATUS, ResumoProgressao,
} from "../../../../services/progressao.service";

const corStatus: Record<string, string> = {
  ATIVA: "border-emerald-800/60 bg-emerald-950/30 text-emerald-300",
  AVISO: "border-amber-800/60 bg-amber-950/30 text-amber-300",
  REMOVIDA: "border-red-900/60 bg-red-950/30 text-neutral-400 line-through",
};

// Categorias e Níveis — visão real da progressão por motorista (substitui a
// antiga tela simulada de "categorias habilitadas" com taxonomia fixa). A
// liberação/remoção manual é feita nos detalhes de cada motorista.
const CategoriasNiveisPage: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;
  const [linhas, setLinhas] = useState<MotoristaProgressaoLinha[] | null>(null);
  const [categorias, setCategorias] = useState<RequisitoCategoria[]>([]);
  const [resumo, setResumo] = useState<ResumoProgressao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [status, setStatus] = useState("");
  const [nivel, setNivel] = useState("");
  const semFranquia = rede.isMaster && !tenantId;

  useCarregamento((ativo) => {
    if (semFranquia) return;
    return Promise.all([progressaoService.categorias(tenantId), progressaoService.resumo(tenantId)])
      .then(([c, r]) => { if (ativo()) { setCategorias(c); setResumo(r); } })
      .catch(() => undefined);
  }, [tenantId, semFranquia]);

  // Busca com espera de 250 ms (digitação): resposta de filtro antigo é descartada via ativo().
  const { loading } = useCarregamento(async (ativo) => {
    if (semFranquia) return;
    await new Promise((r) => setTimeout(r, 250));
    if (!ativo()) return;
    try {
      const l = await progressaoService.motoristas(tenantId, { busca: busca || undefined, categoriaId: categoriaId || undefined, status: status || undefined, nivel: nivel || undefined });
      if (ativo()) { setLinhas(l); setErro(null); }
    } catch (e) {
      if (ativo()) setErro(msgErroApi(e, "Não foi possível carregar os motoristas."));
    }
  }, [tenantId, semFranquia, busca, categoriaId, status, nivel]);

  const selectCls = "rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white outline-none focus:border-[#0055FF]";

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader
        title="Categorias e Níveis"
        subtitle="Categorias liberadas para cada motorista pela progressão por desempenho, e o nível de fidelidade de cada um."
        actions={
          <button onClick={() => navigate("/categorias/progressao")} className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:border-[#0055FF]">
            <TrendingUp size={15} /> Configurar progressão
          </button>
        }
      />
      <MotoristasTopNav />
      <RedeVisaoBar />

      {semFranquia ? (
        <AvisoFranquiaObrigatoria>Escolha uma franquia na barra acima para ver as categorias e os níveis dos motoristas dela.</AvisoFranquiaObrigatoria>
      ) : (
        <>
          {resumo && !resumo.progressaoAtiva && (
            <div className="rounded-lg border border-neutral-700 bg-neutral-900/60 p-3.5 text-sm text-neutral-300">
              A progressão está desligada nesta franquia: o despacho usa a categoria do veículo. As categorias abaixo serão aplicadas quando ela for ligada.
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar motorista" className={`${selectCls} w-full pl-9`} />
            </div>
            <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className={selectCls}>
              <option value="">Todas as categorias</option>
              {categorias.map((c) => <option key={c.categoriaId} value={c.categoriaId}>{c.nome}</option>)}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
              <option value="">Qualquer situação</option>
              <option value="ATIVA">Liberada</option>
              <option value="AVISO">Em aviso</option>
              <option value="REMOVIDA">Removida</option>
            </select>
            <select value={nivel} onChange={(e) => setNivel(e.target.value)} className={selectCls}>
              <option value="">Todos os níveis</option>
              {resumo?.niveis.map((n) => <option key={n.codigo} value={n.codigo}>{n.nome}</option>)}
            </select>
          </div>

          <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr>
                  <th className="px-4 py-3">Motorista</th>
                  <th className="px-4 py-3">Nível</th>
                  <th className="px-4 py-3">Categorias</th>
                  <th className="px-4 py-3 text-right">Corridas</th>
                  <th className="px-4 py-3 text-right">Nota</th>
                  <th className="px-4 py-3 text-right">Aceitação</th>
                  <th className="px-4 py-3 text-right">Cancelamento</th>
                </tr>
              </thead>
              <tbody>
                {erro ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-red-300">{erro}</td></tr>
                ) : !linhas || (loading && linhas.length === 0) ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando motoristas...</td></tr>
                ) : linhas.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum motorista ativo encontrado.</td></tr>
                ) : linhas.map((l) => (
                  <tr key={l.motoristaId} onClick={() => navigate(`/motoristas/${l.motoristaId}`)} className="cursor-pointer border-b border-neutral-800 transition hover:bg-neutral-900/60">
                    <td className="px-4 py-2.5 font-semibold text-white">{l.nome}</td>
                    <td className="px-4 py-2.5">
                      {l.nivel ? (
                        <span className="inline-flex items-center gap-1.5 text-sm">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.nivel.cor }} />{l.nivel.nome}
                          {!l.beneficiosAtivos && <span className="text-[11px] text-amber-300">(pausado)</span>}
                        </span>
                      ) : <span className="text-neutral-500">—</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {l.categorias.length === 0 ? <span className="text-xs text-neutral-500">Aguardando avaliação</span> : l.categorias.map((c) => (
                          <span key={c.categoriaId} title={`${ROTULO_STATUS[c.status]}${c.fixada ? " (manual)" : ""}${!c.recebendo ? " — pausada pelo motorista" : ""}`} className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${corStatus[c.status]}`}>
                            {c.nome}{c.fixada ? " •" : ""}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">{l.metricas?.corridasConcluidas ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right">{l.metricas?.nota != null ? l.metricas.nota.toFixed(2) : "—"}</td>
                    <td className="px-4 py-2.5 text-right">{l.metricas?.aceitacaoPct != null ? `${l.metricas.aceitacaoPct}%` : "—"}</td>
                    <td className="px-4 py-2.5 text-right">{l.metricas?.cancelamentoPct != null ? `${l.metricas.cancelamentoPct}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-neutral-500">• = decisão manual da franquia. Clique no motorista para liberar ou remover categorias.</p>
        </>
      )}
    </div>
  );
};

export default CategoriasNiveisPage;
