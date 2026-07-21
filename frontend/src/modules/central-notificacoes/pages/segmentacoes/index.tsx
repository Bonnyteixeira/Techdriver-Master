import React, { useEffect, useState } from "react";
import { Plus, Trash2, Layers } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Textarea } from "../../../../components/ui/textarea";
import { Checkbox } from "../../../../components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { listarCidades, City } from "../../../../services/cities.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import { segmentacoesService, Segmentacao, criteriosVazios, CriteriosSegmentacao } from "../../../../services/central-notificacoes-mock.service";
import { CentralNotifPageHeader, CentralNotifTopNav, SectionCard } from "../../components/shared";

const resumoCriterios = (c: CriteriosSegmentacao): string => {
  const partes: string[] = [];
  partes.push(c.publico === "AMBOS" ? "Motoristas e Passageiros" : c.publico === "MOTORISTAS" ? "Motoristas" : "Passageiros");
  if (c.status !== "TODOS") partes.push(c.status === "ATIVOS" ? "Ativos" : "Inativos");
  if (c.cidades.length > 0) partes.push(`${c.cidades.length} cidade(s)`);
  if (c.categorias.length > 0) partes.push(`${c.categorias.length} categoria(s)`);
  if (c.franquiaIds.length > 0) partes.push(`${c.franquiaIds.length} franquia(s)`);
  return partes.join(" · ");
};

const Segmentacoes: React.FC = () => {
  const rede = useRedeVisao();
  const [segmentacoes, setSegmentacoes] = useState<Segmentacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [criterios, setCriterios] = useState<CriteriosSegmentacao>(criteriosVazios());
  const [cidades, setCidades] = useState<City[]>([]);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    setLoading(true);
    segmentacoesService.list(rede.tenantId).then(setSegmentacoes).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);
  useEffect(() => {
    listarCidades({ tenantId: rede.tenantId }).then(setCidades).catch(() => setCidades([]));
    serviceCategoriesService.list(rede.tenantId).then(setCategorias).catch(() => setCategorias([]));
  }, [rede.tenantId]);

  const toggleEmLista = (lista: string[], valor: string) => lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];

  const resetForm = () => { setNome(""); setDescricao(""); setCriterios(criteriosVazios()); setShowForm(false); };

  const criar = async () => {
    if (!nome.trim()) return;
    setSalvando(true);
    await segmentacoesService.create({ tenantId: rede.tenantId ?? "REDE", nome: nome.trim(), descricao: descricao.trim(), criterios });
    setSalvando(false);
    resetForm();
    carregar();
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover esta segmentação?")) return;
    await segmentacoesService.remove(id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralNotifPageHeader
        title="Segmentações"
        subtitle="Públicos reutilizáveis para campanhas futuras."
        actions={<button onClick={() => setShowForm((v) => !v)} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={15} /> Nova Segmentação</button>}
      />
      <CentralNotifTopNav />

      {showForm && (
        <SectionCard title="Nova Segmentação">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input label="Nome *" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Motoristas Premium" />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Público</label>
              <Select value={criterios.publico} onValueChange={(v) => setCriterios((c) => ({ ...c, publico: v as CriteriosSegmentacao["publico"] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="AMBOS">Motoristas e Passageiros</SelectItem>
                  <SelectItem value="MOTORISTAS">Somente Motoristas</SelectItem>
                  <SelectItem value="PASSAGEIROS">Somente Passageiros</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2"><Textarea label="Descrição" rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Para que serve este público?" /></div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Status</label>
              <Select value={criterios.status} onValueChange={(v) => setCriterios((c) => ({ ...c, status: v as CriteriosSegmentacao["status"] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="TODOS">Ativos e Inativos</SelectItem>
                  <SelectItem value="ATIVOS">Somente Ativos</SelectItem>
                  <SelectItem value="INATIVOS">Somente Inativos</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {rede.isMaster && (
            <div className="mt-4">
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Franquias</label>
              <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-neutral-800 bg-neutral-950/60 p-3 sm:grid-cols-3">
                {rede.tenants.map((t) => (
                  <label key={t.id} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
                    <Checkbox checked={criterios.franquiaIds.includes(t.id)} onCheckedChange={() => setCriterios((c) => ({ ...c, franquiaIds: toggleEmLista(c.franquiaIds, t.id) }))} />
                    {t.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4">
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Cidades</label>
            <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-neutral-800 bg-neutral-950/60 p-3 sm:grid-cols-3">
              {cidades.length === 0 && <p className="col-span-full text-xs text-neutral-500">Nenhuma cidade cadastrada.</p>}
              {cidades.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
                  <Checkbox checked={criterios.cidades.includes(c.name)} onCheckedChange={() => setCriterios((cr) => ({ ...cr, cidades: toggleEmLista(cr.cidades, c.name) }))} />
                  {c.name}
                </label>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Categorias</label>
            <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-neutral-800 bg-neutral-950/60 p-3 sm:grid-cols-3">
              {categorias.length === 0 && <p className="col-span-full text-xs text-neutral-500">Nenhuma categoria cadastrada.</p>}
              {categorias.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
                  <Checkbox checked={criterios.categorias.includes(c.name)} onCheckedChange={() => setCriterios((cr) => ({ ...cr, categorias: toggleEmLista(cr.categorias, c.name) }))} />
                  {c.name}
                </label>
              ))}
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button onClick={() => void criar()} disabled={salvando || !nome.trim()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Segmentação"}</button>
            <button onClick={resetForm} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
          </div>
        </SectionCard>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
      ) : segmentacoes.length === 0 ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-12 text-center">
          <Layers size={36} className="mx-auto mb-3 text-neutral-600" />
          <p className="text-neutral-400">Nenhuma segmentação cadastrada ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {segmentacoes.map((s) => (
            <div key={s.id} className="space-y-2 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-white">{s.nome}</p>
                <button onClick={() => void remover(s.id)} title="Remover" className="text-neutral-500 transition hover:text-red-400"><Trash2 size={15} /></button>
              </div>
              {s.descricao && <p className="text-xs text-neutral-400">{s.descricao}</p>}
              <p className="text-xs text-neutral-500">{resumoCriterios(s.criterios)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Segmentacoes;
