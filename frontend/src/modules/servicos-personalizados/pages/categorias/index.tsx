import React, { useState } from "react";
import { Plus, Edit3, Trash2, Check, X } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useToast } from "../../../../components/ui/toast";
import NumberInput from "../../../../components/ui/number-input";
import { ServicosPageHeader, ServicosTopNav, SectionCard, ServicoIcon, FranquiaGuard } from "../../components/shared";
import {
  categoriasServicoService, CategoriaServico, CORES_SERVICO, ICONES_SERVICO, mensagemErroServicos,
} from "../../../../services/servicos-personalizados-mock.service";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500";

// Editor em nível de módulo: declarado dentro de CategoriasServico, virava um
// componente NOVO a cada render do pai e remontava — o que o usuário já tinha
// digitado era descartado em qualquer re-render (toast, carregamento, etc.).
const Editor: React.FC<{ value: CategoriaServico; onCancel: () => void; onSalvar: (c: CategoriaServico) => Promise<void> }> = ({ value, onCancel, onSalvar }) => {
  const [c, setC] = useState(value);
  return (
    <div className="rounded-lg border border-[#0055FF]/40 bg-neutral-950 p-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div><label className="mb-1 block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Nome</label><input value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} className={inputCls} autoFocus /></div>
        <div><label className="mb-1 block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Ordem</label><NumberInput value={c.ordem} onChange={(n) => setC({ ...c, ordem: n })} decimal={false} className={`${inputCls} w-20`} /></div>
        <div className="flex items-end"><label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300"><input type="checkbox" checked={c.status === "ATIVO"} onChange={(e) => setC({ ...c, status: e.target.checked ? "ATIVO" : "INATIVO" })} className="h-4 w-4" /> Ativa</label></div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Ícone</label>
          <div className="flex flex-wrap gap-1.5">
            {ICONES_SERVICO.slice(0, 12).map((ic) => <button key={ic} type="button" onClick={() => setC({ ...c, icone: ic })} className={`flex h-8 w-8 items-center justify-center rounded-lg border ${c.icone === ic ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}><ServicoIcon name={ic} size={15} /></button>)}
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Cor</label>
          <div className="flex flex-wrap gap-1.5">
            {CORES_SERVICO.map((col) => <button key={col} type="button" onClick={() => setC({ ...c, cor: col })} className={`h-8 w-8 rounded-lg border-2 ${c.cor === col ? "border-white" : "border-transparent"}`} style={{ backgroundColor: col }} />)}
          </div>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button onClick={onCancel} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-300"><X size={13} /> Cancelar</button>
        <button onClick={() => void onSalvar(c)} className="inline-flex items-center gap-1 rounded-lg bg-[#0055FF] px-3 py-1.5 text-xs font-semibold text-white"><Check size={13} /> Salvar</button>
      </div>
    </div>
  );
};

const CategoriasServico: React.FC = () => {
  const rede = useRedeVisao();
  const { toast } = useToast();
  const [categorias, setCategorias] = useState<CategoriaServico[]>([]);
  const [editando, setEditando] = useState<CategoriaServico | null>(null);
  const [criando, setCriando] = useState(false);

  const { loading, recarregar: load } = useCarregamento(() => {
    return categoriasServicoService.list(rede.tenantId).then(setCategorias);
  }, [rede.tenantId]);

  const podeCriar = !(rede.isMaster && !rede.tenantId);
  const tid = rede.tenantId ?? rede.tenants[0]?.id ?? "";

  const novaBase = (): CategoriaServico => ({ id: "", tenantId: tid, nome: "", icone: ICONES_SERVICO[0], cor: CORES_SERVICO[0], ordem: categorias.length, status: "ATIVO" });

  const salvar = async (cat: CategoriaServico) => {
    if (!cat.nome.trim()) { toast({ variant: "destructive", title: "Informe o nome da categoria." }); return; }
    try {
      if (cat.id) { await categoriasServicoService.update(cat.id, cat); toast({ variant: "success", title: "Categoria atualizada" }); }
      else { const { id: _omit, ...payload } = cat; void _omit; await categoriasServicoService.create(payload); toast({ variant: "success", title: "Categoria criada" }); }
      setEditando(null); setCriando(false); load();
    } catch (error) { toast({ variant: "destructive", title: "Erro ao salvar categoria", description: mensagemErroServicos(error, "Não foi possível salvar a categoria.") }); }
  };

  const excluir = async (cat: CategoriaServico) => {
    if (!window.confirm(`Excluir a categoria "${cat.nome}"?`)) return;
    try { await categoriasServicoService.remove(cat.id); toast({ variant: "success", title: "Categoria excluída" }); load(); }
    catch (error) { toast({ variant: "destructive", title: "Erro ao excluir", description: mensagemErroServicos(error, "Não foi possível excluir a categoria.") }); }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader
        title="Categorias"
        subtitle="Organize seus serviços em categorias personalizadas."
        actions={podeCriar && !criando ? <button onClick={() => setCriando(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Categoria</button> : undefined}
      />
      <ServicosTopNav />
      <RedeVisaoBar />

      <FranquiaGuard>
        <SectionCard>
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : (
            <div className="space-y-2.5">
              {criando && <Editor value={novaBase()} onCancel={() => setCriando(false)} onSalvar={salvar} />}
              {categorias.length === 0 && !criando && <p className="py-8 text-center text-sm text-neutral-400">Nenhuma categoria cadastrada.</p>}
              {categorias.map((cat) => editando?.id === cat.id ? (
                <Editor key={cat.id} value={cat} onCancel={() => setEditando(null)} onSalvar={salvar} />
              ) : (
                <div key={cat.id} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: `${cat.cor}22`, color: cat.cor }}><ServicoIcon name={cat.icone} size={17} /></span>
                    <div>
                      <p className="font-semibold text-white">{cat.nome}</p>
                      <p className="text-xs text-neutral-500">Ordem {cat.ordem} · {cat.status === "ATIVO" ? "Ativa" : "Inativa"}</p>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button onClick={() => setEditando(cat)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Edit3 size={15} /></button>
                    <button onClick={() => void excluir(cat)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-rose-400 transition hover:border-rose-500"><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </FranquiaGuard>
    </div>
  );
};

export default CategoriasServico;
