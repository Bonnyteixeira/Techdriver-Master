import React, { useEffect, useState } from "react";
import { Plus, Rocket, Trash2, CheckCircle2, LayoutTemplate, Pencil } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { Input } from "../../../../components/ui/input";
import { Textarea } from "../../../../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import {
  modelosOperacionaisService, metodosService, ModeloOperacional, MetodosConfig, METODOS, MetodoDistribuicao,
} from "../../../../services/central-despacho-mock.service";
import { CentralDespachoPageHeader, CentralDespachoTopNav, SectionCard, MetodoBadge } from "../../components/shared";

const ModelosOperacionais: React.FC = () => {
  const rede = useRedeVisao();
  const [modelos, setModelos] = useState<ModeloOperacional[]>([]);
  const [metodosAtivos, setMetodosAtivos] = useState<MetodosConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [metodoPrincipal, setMetodoPrincipal] = useState<MetodoDistribuicao>("OFERTA_ABERTA");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aplicando, setAplicando] = useState<string | null>(null);

  const carregar = async () => {
    const [lista, atual] = await Promise.all([
      modelosOperacionaisService.list(rede.tenantId),
      metodosService.get(rede.tenantId),
    ]);
    setModelos(lista);
    setMetodosAtivos(atual);
    setLoading(false);
  };

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const [lista, atual] = await Promise.all([
        modelosOperacionaisService.list(rede.tenantId),
        metodosService.get(rede.tenantId),
      ]);
      if (!ativo) return;
      setModelos(lista);
      setMetodosAtivos(atual);
      setLoading(false);
    })();
    return () => { ativo = false; };
  }, [rede.tenantId]);

  // O modelo "em uso" é sempre derivado comparando a configuração salva do modelo com a
  // configuração ativa de verdade (GET /dispatch/metodos) — não um estado local que
  // sumiria depois do timeout de confirmação, nem um campo "aplicado" desatualizável.
  const ehModeloEmUso = (m: ModeloOperacional) => !!metodosAtivos && JSON.stringify(m.configuracoes) === JSON.stringify(metodosAtivos);

  const abrirNovo = () => {
    setEditandoId(null); setErro(null);
    setNome(""); setDescricao(""); setMetodoPrincipal("OFERTA_ABERTA");
    setShowForm((v) => !v);
  };

  const abrirEdicao = (m: ModeloOperacional) => {
    setEditandoId(m.id); setErro(null);
    setNome(m.nome); setDescricao(m.descricao ?? ""); setMetodoPrincipal(m.metodoPrincipal);
    setShowForm(true);
  };

  const salvar = async () => {
    if (!nome.trim()) return;
    setSalvando(true); setErro(null);
    try {
      if (editandoId) {
        const alvo = modelos.find((m) => m.id === editandoId)!;
        const configuracoes: MetodosConfig = { ...alvo.configuracoes, metodoAtivo: metodoPrincipal };
        await modelosOperacionaisService.update(rede.tenantId, editandoId, { nome: nome.trim(), descricao: descricao.trim(), metodoPrincipal, configuracoes });
      } else {
        const atual = await metodosService.get(rede.tenantId);
        const configuracoes: MetodosConfig = { ...atual, metodoAtivo: metodoPrincipal };
        await modelosOperacionaisService.create(rede.tenantId, { nome: nome.trim(), descricao: descricao.trim(), metodoPrincipal, configuracoes });
      }
      setShowForm(false); setEditandoId(null);
      setNome(""); setDescricao(""); setMetodoPrincipal("OFERTA_ABERTA");
      void carregar();
    } catch (err: any) {
      setErro(err?.response?.data?.message ?? err?.message ?? "Não foi possível salvar o modelo.");
    } finally {
      setSalvando(false);
    }
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover este modelo?")) return;
    await modelosOperacionaisService.remove(rede.tenantId, id);
    void carregar();
  };

  const aplicar = async (id: string) => {
    setAplicando(id);
    await modelosOperacionaisService.aplicar(rede.tenantId, id);
    await carregar();
    setAplicando(null);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralDespachoPageHeader
        title="Modelos Operacionais"
        subtitle="Biblioteca de configurações prontas para aplicar rapidamente."
        actions={<button onClick={abrirNovo} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={15} /> Novo Modelo</button>}
      />
      <CentralDespachoTopNav />
      <RedeVisaoBar />

      {showForm && (
        <SectionCard
          title={editandoId ? "Editar Modelo" : "Novo Modelo"}
          description={editandoId ? "Renomeie, ajuste a descrição ou o método principal deste modelo salvo." : "Salva a configuração atual de Métodos de Distribuição com um nome e método principal escolhido."}
        >
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input label="Nome *" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Modelo Zona Rural" />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Método Principal</label>
              <Select value={metodoPrincipal} onValueChange={(v) => setMetodoPrincipal(v as MetodoDistribuicao)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {METODOS.filter((m) => !m.futuro).map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2"><Textarea label="Descrição" rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Para que operação este modelo é indicado?" /></div>
          </div>
          {erro && <p className="mt-2 text-sm text-red-400">{erro}</p>}
          <div className="mt-4 flex gap-2">
            <button onClick={() => void salvar()} disabled={salvando || !nome.trim()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : editandoId ? "Salvar Alterações" : "Salvar Modelo"}</button>
            <button onClick={() => { setShowForm(false); setEditandoId(null); }} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
          </div>
        </SectionCard>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
      ) : modelos.length === 0 ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-12 text-center">
          <LayoutTemplate size={36} className="mx-auto mb-3 text-neutral-600" />
          <p className="text-neutral-400">Nenhum modelo cadastrado ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {modelos.map((m) => {
            const emUso = ehModeloEmUso(m);
            return (
              <div key={m.id} className={`space-y-2.5 rounded-xl border p-4 ${emUso ? "border-emerald-700/60 bg-emerald-500/5" : "border-neutral-800 bg-neutral-900"}`}>
                <div className="flex items-start justify-between gap-2">
                  <MetodoBadge metodo={m.metodoPrincipal} />
                  {!m.padrao && (
                    <div className="flex items-center gap-1">
                      <button onClick={() => abrirEdicao(m)} title="Editar" className="text-neutral-500 transition hover:text-blue-400"><Pencil size={15} /></button>
                      <button onClick={() => void remover(m.id)} title="Remover" className="text-neutral-500 transition hover:text-red-400"><Trash2 size={15} /></button>
                    </div>
                  )}
                </div>
                <p className="font-semibold text-white">{m.nome}</p>
                <p className="line-clamp-2 text-xs text-neutral-500">{m.descricao}</p>
                {emUso && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 size={12} /> Modelo em uso
                  </span>
                )}
                <button
                  onClick={() => void aplicar(m.id)}
                  disabled={aplicando === m.id || emUso}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-700 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {emUso ? "Já aplicado" : <><Rocket size={12} /> {aplicando === m.id ? "Aplicando..." : "Aplicar Modelo"}</>}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ModelosOperacionais;
