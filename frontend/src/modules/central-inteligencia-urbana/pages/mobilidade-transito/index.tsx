import React, { useEffect, useState } from "react";
import { Gauge, Pencil, Plus, RefreshCw, Route as RouteIcon, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { useAuth } from "../../../../contexts/AuthContext";
import { listarCidades, City } from "../../../../services/cities.service";
import { urbanIntelligenceService, CriticalRoute, MobilidadeAvaliacao } from "../../../../services/urban-intelligence.service";
import { CiuPageHeader, CiuTopNav, EmptyState, SectionCard } from "../../components/shared";
import { TableCard } from "../../../../components/ui/panel";
import { useCarregamento } from "../../../../hooks/useCarregamento";

interface FormState {
  nome: string;
  cidadeId: string;
  origemEndereco: string;
  origemLat: string;
  origemLng: string;
  destinoEndereco: string;
  destinoLat: string;
  destinoLng: string;
}

const FORM_VAZIO: FormState = { nome: "", cidadeId: "", origemEndereco: "", origemLat: "", origemLng: "", destinoEndereco: "", destinoLat: "", destinoLng: "" };

const NIVEL_COR: Record<MobilidadeAvaliacao["nivelCongestionamento"], string> = {
  LEVE: "bg-emerald-500/10 text-emerald-300",
  MODERADO: "bg-amber-500/10 text-amber-300",
  INTENSO: "bg-red-500/10 text-red-300",
};
const NIVEL_LABEL: Record<MobilidadeAvaliacao["nivelCongestionamento"], string> = { LEVE: "Leve", MODERADO: "Moderado", INTENSO: "Intenso" };

const MobilidadeTransito: React.FC = () => {
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [cidades, setCidades] = useState<City[]>([]);
  const [cidadeSelecionada, setCidadeSelecionada] = useState("");
  const [rotas, setRotas] = useState<CriticalRoute[]>([]);
  // Avaliações valem só para a cidade/franquia em que foram geradas — trocar o
  // escopo as esconde (antes um effect zerava o estado depois do render).
  const escopoAvaliacao = `${tenantId ?? ""}|${cidadeSelecionada}`;
  const [avaliacoesGeradas, setAvaliacoesGeradas] = useState<{ escopo: string; lista: MobilidadeAvaliacao[] } | null>(null);
  const avaliacoes = avaliacoesGeradas?.escopo === escopoAvaliacao ? avaliacoesGeradas.lista : null;
  const [avaliando, setAvaliando] = useState(false);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<CriticalRoute | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState<FormState>(FORM_VAZIO);

  useEffect(() => { listarCidades({ tenantId }).then(setCidades).catch(() => setCidades([])); }, [tenantId]);

  const { loading, recarregar: recarregarRotas } = useCarregamento(() => {
    return urbanIntelligenceService.listCriticalRoutes(cidadeSelecionada || undefined, tenantId).then(setRotas).catch(() => setRotas([]));
  }, [cidadeSelecionada, tenantId]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, cidadeId: cidadeSelecionada }); setModalAberto(true); };
  const abrirEdicao = (r: CriticalRoute) => {
    setEditando(r);
    setForm({
      nome: r.nome, cidadeId: r.cidadeId,
      origemEndereco: r.origemEndereco, origemLat: String(r.origemLat), origemLng: String(r.origemLng),
      destinoEndereco: r.destinoEndereco, destinoLat: String(r.destinoLat), destinoLng: String(r.destinoLng),
    });
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!form.nome.trim() || !form.cidadeId || !form.origemLat || !form.origemLng || !form.destinoLat || !form.destinoLng) return;
    setSalvando(true);
    const payload = {
      nome: form.nome.trim(), cidadeId: form.cidadeId,
      origemEndereco: form.origemEndereco.trim(), origemLat: Number(form.origemLat), origemLng: Number(form.origemLng),
      destinoEndereco: form.destinoEndereco.trim(), destinoLat: Number(form.destinoLat), destinoLng: Number(form.destinoLng),
      ativa: true,
    };
    if (editando) await urbanIntelligenceService.updateCriticalRoute(editando.id, payload).catch(() => null);
    else await urbanIntelligenceService.createCriticalRoute(payload).catch(() => null);
    setSalvando(false);
    setModalAberto(false);
    void recarregarRotas();
  };

  const remover = async (r: CriticalRoute) => {
    if (!window.confirm(`Excluir "${r.nome}"?`)) return;
    await urbanIntelligenceService.removeCriticalRoute(r.id);
    void recarregarRotas();
  };

  const avaliarTransito = async () => {
    if (!cidadeSelecionada) return;
    setAvaliando(true);
    const result = await urbanIntelligenceService.getMobilidade(cidadeSelecionada, tenantId).catch(() => []);
    setAvaliacoesGeradas({ escopo: escopoAvaliacao, lista: result });
    setAvaliando(false);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CiuPageHeader
        title="Mobilidade e Trânsito"
        subtitle="Rotas críticas avaliadas ao vivo contra o trânsito real (Google Directions API com departure_time=now)."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Rota Crítica</button>}
      />
      <CiuTopNav />

      <SectionCard title="Avaliação de Trânsito" description="Selecione a cidade para avaliar as rotas críticas cadastradas contra o trânsito atual." accent>
        <div className="flex flex-wrap items-center gap-2">
          <select value={cidadeSelecionada} onChange={(e) => setCidadeSelecionada(e.target.value)} className="min-w-[220px] rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Selecione a cidade</option>
            {cidades.map((c) => <option key={c.id} value={c.id}>{c.name}/{c.state}</option>)}
          </select>
          <button
            onClick={() => void avaliarTransito()}
            disabled={!cidadeSelecionada || avaliando}
            className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
          >
            <RefreshCw size={14} className={avaliando ? "animate-spin" : ""} /> Avaliar Trânsito Agora
          </button>
        </div>

        {avaliacoes && (
          avaliacoes.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">Nenhuma rota crítica ativa para esta cidade.</p>
          ) : (
            <TableCard className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                  <tr>
                    <th className="px-4 py-3">Rota</th>
                    <th className="px-4 py-3">Distância</th>
                    <th className="px-4 py-3">Duração Normal</th>
                    <th className="px-4 py-3">Duração com Trânsito</th>
                    <th className="px-4 py-3">Nível</th>
                  </tr>
                </thead>
                <tbody>
                  {avaliacoes.map((a) => (
                    <tr key={a.id} className="border-b border-neutral-800 last:border-0">
                      <td className="px-4 py-2.5 font-semibold text-white"><span className="flex items-center gap-1.5"><RouteIcon size={14} className="text-[#0055FF]" /> {a.nome}</span></td>
                      <td className="px-4 py-2.5 text-neutral-300">{a.distanciaKm.toFixed(1)} km</td>
                      <td className="px-4 py-2.5 text-neutral-300">{a.duracaoNormalMinutos} min</td>
                      <td className="px-4 py-2.5 text-neutral-300">{a.duracaoComTransitoMinutos} min</td>
                      <td className="px-4 py-2.5"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${NIVEL_COR[a.nivelCongestionamento]}`}><Gauge size={11} /> {NIVEL_LABEL[a.nivelCongestionamento]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
          )
        )}
      </SectionCard>

      <SectionCard title="Rotas Críticas Cadastradas" description={`${rotas.length} rota(s)${cidadeSelecionada ? " nesta cidade" : ""}.`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : rotas.length === 0 ? (
          <EmptyState>Nenhuma rota crítica cadastrada{cidadeSelecionada ? " para esta cidade" : ""}.</EmptyState>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {rotas.map((r) => (
              <div key={r.id} className="flex items-start justify-between rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{r.nome}</p>
                  <p className="truncate text-xs text-neutral-500">{r.origemEndereco} → {r.destinoEndereco}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button onClick={() => abrirEdicao(r)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                  <button onClick={() => void remover(r)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editando ? "Editar Rota Crítica" : "Nova Rota Crítica"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
                <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Acesso ao Terminal Rodoviário" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
                <select value={form.cidadeId} onChange={(e) => setForm({ ...form, cidadeId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione</option>
                  {cidades.map((c) => <option key={c.id} value={c.id}>{c.name}/{c.state}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Endereço de Origem</label>
              <input value={form.origemEndereco} onChange={(e) => setForm({ ...form, origemEndereco: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input type="number" step="0.0000001" placeholder="Latitude de origem" value={form.origemLat} onChange={(e) => setForm({ ...form, origemLat: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              <input type="number" step="0.0000001" placeholder="Longitude de origem" value={form.origemLng} onChange={(e) => setForm({ ...form, origemLng: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Endereço de Destino</label>
              <input value={form.destinoEndereco} onChange={(e) => setForm({ ...form, destinoEndereco: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input type="number" step="0.0000001" placeholder="Latitude de destino" value={form.destinoLat} onChange={(e) => setForm({ ...form, destinoLat: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              <input type="number" step="0.0000001" placeholder="Longitude de destino" value={form.destinoLng} onChange={(e) => setForm({ ...form, destinoLng: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.cidadeId || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MobilidadeTransito;
