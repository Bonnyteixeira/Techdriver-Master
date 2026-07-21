import React, { useEffect, useMemo, useState } from "react";
import { Filter, Plus, Trash2, Users } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import { FiltrosSegmento, Segmento, segmentosService } from "../../../../services/marketing-mock.service";
import { MarketingPageHeader, MarketingTopNav, SectionCard, TenantSelectField } from "../../components/shared";

const FILTROS_VAZIO: FiltrosSegmento = { cidade: "", publico: "AMBOS", categoria: "", faixaEtariaMin: null, faixaEtariaMax: null, semCorridaHaDias: null };

function idade(birthDate?: string | null): number | null {
  if (!birthDate) return null;
  const diff = Date.now() - new Date(birthDate).getTime();
  return Math.floor(diff / (365.25 * 24 * 3600 * 1000));
}

const SegmentacaoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [segmentos, setSegmentos] = useState<Segmento[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [tenantId, setTenantId] = useState("");
  const [nome, setNome] = useState("");
  const [filtros, setFiltros] = useState<FiltrosSegmento>({ ...FILTROS_VAZIO });

  const carregar = () => {
    setLoading(true);
    Promise.all([
      segmentosService.list(rede.tenantId),
      listarPassageiros({ tenantId: rede.tenantId, limit: 500 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 500 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      serviceCategoriesService.list(rede.tenantId),
    ]).then(([seg, pax, mot, cor, cat]) => {
      setSegmentos(seg); setPassageiros(pax.data); setMotoristas(mot.data); setCorridas(cor.data); setCategorias(cat);
    }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const cidades = useMemo(() => Array.from(new Set([...passageiros.map((p) => p.city), ...motoristas.map((m) => m.city)].filter(Boolean))).sort() as string[], [passageiros, motoristas]);

  const ultimaCorridaPorPassageiro = useMemo(() => {
    const mapa = new Map<string, number>();
    corridas.forEach((c) => {
      if (c.status !== "FINALIZADA") return;
      const ts = new Date(c.createdAt).getTime();
      const atual = mapa.get(c.passageiroId);
      if (!atual || ts > atual) mapa.set(c.passageiroId, ts);
    });
    return mapa;
  }, [corridas]);

  const estimarAlcance = (f: FiltrosSegmento): number => {
    let base: { city?: string | null; birthDate?: string | null; id: string }[] = [];
    if (f.publico === "PASSAGEIROS") base = passageiros;
    else if (f.publico === "MOTORISTAS") base = motoristas;
    else base = [...passageiros, ...motoristas];

    return base.filter((p) => {
      if (f.cidade && p.city !== f.cidade) return false;
      const anos = idade(p.birthDate);
      if (f.faixaEtariaMin != null && (anos == null || anos < f.faixaEtariaMin)) return false;
      if (f.faixaEtariaMax != null && (anos == null || anos > f.faixaEtariaMax)) return false;
      if (f.semCorridaHaDias != null) {
        const ultima = ultimaCorridaPorPassageiro.get(p.id);
        const diasSemCorrida = ultima ? (Date.now() - ultima) / (24 * 3600 * 1000) : Infinity;
        if (diasSemCorrida < f.semCorridaHaDias) return false;
      }
      return true;
    }).length;
  };

  const abrirNovo = () => { setTenantId(rede.tenantId ?? ""); setNome(""); setFiltros({ ...FILTROS_VAZIO }); setModalAberto(true); };

  const salvar = async () => {
    const tid = rede.isMaster ? tenantId : rede.tenantId;
    if (!tid || !nome.trim()) return;
    setSalvando(true);
    await segmentosService.create({ tenantId: tid, nome, filtros }, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (s: Segmento) => { await segmentosService.remove(s.id, user?.name ?? "Sistema"); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Segmentação"
        subtitle="Construa públicos-alvo específicos para campanhas e promoções."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Segmento</button>}
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <SectionCard title="Segmentos Salvos" description={`${segmentos.length} segmento(s) cadastrado(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : segmentos.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum segmento cadastrado.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {segmentos.map((s) => (
              <div key={s.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                <div className="flex items-center gap-2">
                  <Filter size={16} className="text-sky-400" />
                  <p className="font-semibold text-white">{s.nome}</p>
                </div>
                <div className="mt-2 space-y-0.5 text-xs text-neutral-400">
                  <p>Público: {s.filtros.publico}</p>
                  {s.filtros.cidade && <p>Cidade: {s.filtros.cidade}</p>}
                  {(s.filtros.faixaEtariaMin != null || s.filtros.faixaEtariaMax != null) && <p>Idade: {s.filtros.faixaEtariaMin ?? "—"} a {s.filtros.faixaEtariaMax ?? "—"}</p>}
                  {s.filtros.semCorridaHaDias != null && <p>Sem corrida há mais de {s.filtros.semCorridaHaDias} dias</p>}
                </div>
                <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-sky-800/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-300">
                  <Users size={13} /> Alcance estimado: {estimarAlcance(s.filtros)}
                </div>
                <div className="mt-3 flex justify-end">
                  <button onClick={() => void remover(s)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>Novo Segmento</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={tenantId} onChange={setTenantId} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome do Segmento</label>
              <input value={nome} onChange={(e) => setNome(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Público</label>
              <select value={filtros.publico} onChange={(e) => setFiltros({ ...filtros, publico: e.target.value as FiltrosSegmento["publico"] })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="AMBOS">Ambos</option>
                <option value="PASSAGEIROS">Passageiros</option>
                <option value="MOTORISTAS">Motoristas</option>
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
              <select value={filtros.cidade} onChange={(e) => setFiltros({ ...filtros, cidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Todas</option>
                {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={filtros.categoria} onChange={(e) => setFiltros({ ...filtros, categoria: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Todas</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Sem Corrida Há (dias)</label>
              <input type="number" min={0} value={filtros.semCorridaHaDias ?? ""} onChange={(e) => setFiltros({ ...filtros, semCorridaHaDias: e.target.value ? +e.target.value : null })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Faixa Etária Mínima</label>
              <input type="number" min={0} value={filtros.faixaEtariaMin ?? ""} onChange={(e) => setFiltros({ ...filtros, faixaEtariaMin: e.target.value ? +e.target.value : null })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Faixa Etária Máxima</label>
              <input type="number" min={0} value={filtros.faixaEtariaMax ?? ""} onChange={(e) => setFiltros({ ...filtros, faixaEtariaMax: e.target.value ? +e.target.value : null })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-sky-800/40 bg-sky-500/10 px-3 py-2 text-sm font-semibold text-sky-300">
            <Users size={14} /> Alcance estimado com os filtros atuais: {estimarAlcance(filtros)}
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Segmento"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SegmentacaoPage;
