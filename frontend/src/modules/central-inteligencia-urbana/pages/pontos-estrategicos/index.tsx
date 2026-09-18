import React, { useEffect, useState } from "react";
import { MapPinned, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { Switch } from "../../../../components/ui/switch";
import { useAuth } from "../../../../contexts/AuthContext";
import { listarCidades, City } from "../../../../services/cities.service";
import {
  urbanIntelligenceService, StrategicPoint, StrategicPointTipo,
} from "../../../../services/urban-intelligence.service";
import { CiuPageHeader, CiuTopNav, EmptyState, SectionCard } from "../../components/shared";

const TIPO_LABEL: Record<StrategicPointTipo, string> = {
  HOSPITAL: "Hospital",
  AEROPORTO: "Aeroporto",
  RODOVIARIA: "Rodoviária",
  UNIVERSIDADE: "Universidade",
  SHOPPING: "Shopping",
  ESTADIO: "Estádio",
  PARQUE: "Parque",
  PONTO_TURISTICO: "Ponto Turístico",
};

interface FormState {
  nome: string;
  tipo: StrategicPointTipo;
  cidadeId: string;
  lat: string;
  lng: string;
  endereco: string;
  descricao: string;
  ativo: boolean;
}

const FORM_VAZIO: FormState = { nome: "", tipo: "HOSPITAL", cidadeId: "", lat: "", lng: "", endereco: "", descricao: "", ativo: true };

const PontosEstrategicos: React.FC = () => {
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [pontos, setPontos] = useState<StrategicPoint[]>([]);
  const [cidades, setCidades] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<StrategicPoint | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState<FormState>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    urbanIntelligenceService.listStrategicPoints(tenantId).then(setPontos).catch(() => setPontos([])).finally(() => setLoading(false));
  };

  useEffect(() => { carregar(); }, [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { listarCidades({ tenantId }).then(setCidades).catch(() => setCidades([])); }, [tenantId]);

  const abrirNovo = () => { setEditando(null); setForm(FORM_VAZIO); setModalAberto(true); };
  const abrirEdicao = (p: StrategicPoint) => {
    setEditando(p);
    setForm({ nome: p.nome, tipo: p.tipo, cidadeId: p.cidadeId, lat: String(p.lat), lng: String(p.lng), endereco: p.endereco ?? "", descricao: p.descricao ?? "", ativo: p.ativo });
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!form.nome.trim() || !form.cidadeId || !form.lat || !form.lng) return;
    setSalvando(true);
    const payload = {
      nome: form.nome.trim(),
      tipo: form.tipo,
      cidadeId: form.cidadeId,
      lat: Number(form.lat),
      lng: Number(form.lng),
      endereco: form.endereco.trim() || undefined,
      descricao: form.descricao.trim() || undefined,
      ativo: form.ativo,
    };
    if (editando) await urbanIntelligenceService.updateStrategicPoint(editando.id, payload).catch(() => null);
    else await urbanIntelligenceService.createStrategicPoint(payload as any).catch(() => null);
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (p: StrategicPoint) => {
    if (!window.confirm(`Excluir "${p.nome}"?`)) return;
    await urbanIntelligenceService.removeStrategicPoint(p.id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CiuPageHeader
        title="Pontos Estratégicos"
        subtitle="Hospitais, aeroportos, rodoviárias, universidades, shoppings, estádios, parques e pontos turísticos."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Ponto</button>}
      />
      <CiuTopNav />

      <SectionCard title="Pontos Cadastrados" description={`${pontos.length} ponto(s).`} accent>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : pontos.length === 0 ? (
          <EmptyState>Nenhum ponto estratégico cadastrado.</EmptyState>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {pontos.map((p) => (
              <div key={p.id} className="flex items-start justify-between rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold text-white"><MapPinned size={14} className="shrink-0 text-fuchsia-400" /> {p.nome}</p>
                  <p className="text-xs text-neutral-500">{TIPO_LABEL[p.tipo]} · {p.cidadeNome}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button onClick={() => abrirEdicao(p)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                  <button onClick={() => void remover(p)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editando ? "Editar Ponto Estratégico" : "Novo Ponto Estratégico"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Aeroporto de Congonhas" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as StrategicPointTipo })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {Object.entries(TIPO_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
                <select value={form.cidadeId} onChange={(e) => setForm({ ...form, cidadeId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione</option>
                  {cidades.map((c) => <option key={c.id} value={c.id}>{c.name}/{c.state}</option>)}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Latitude</label>
                <input type="number" step="0.0000001" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} placeholder="-23.5505" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Longitude</label>
                <input type="number" step="0.0000001" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} placeholder="-46.6333" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Endereço</label>
              <input value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
              <span>Destacar no App</span>
              <Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} />
            </label>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.cidadeId || !form.lat || !form.lng || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PontosEstrategicos;
