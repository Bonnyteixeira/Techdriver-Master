import React, { useEffect, useMemo, useState } from "react";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { fmtBRL } from "../../../../lib/utils";
import { Produto, produtosService, StatusItem, TipoDisponibilidade } from "../../../../services/marketplace-mock.service";
import { exportarCsv, MarketplacePageHeader, MarketplaceTopNav, SectionCard, StatusItemBadge, TenantSelectField } from "../../components/shared";

const FORM_VAZIO = {
  tenantId: "", nome: "", sku: "", categoria: "", subcategoria: "", descricao: "", fornecedor: "", marca: "",
  preco: 0, precoPromocional: "", comissaoPercentual: 0, valorCusto: 0, quantidade: 0, estoqueMinimo: 0,
  imagemPrincipal: "", galeria: "", disponibilidadeTipo: "TODA_REDE" as TipoDisponibilidade, disponibilidadeValor: "",
  status: "ATIVO" as StatusItem,
};

const ProdutosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Produto | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [busca, setBusca] = useState("");

  const carregar = () => {
    setLoading(true);
    produtosService.list(rede.tenantId).then(setProdutos).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const categorias = useMemo(() => Array.from(new Set(produtos.map((p) => p.categoria))).sort(), [produtos]);

  const filtrados = useMemo(() => produtos.filter((p) => {
    if (filtroCategoria && p.categoria !== filtroCategoria) return false;
    if (busca && !p.nome.toLowerCase().includes(busca.toLowerCase()) && !p.sku.toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  }), [produtos, filtroCategoria, busca]);

  const margem = (preco: number, custo: number) => (preco > 0 ? ((preco - custo) / preco) * 100 : 0);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (p: Produto) => {
    setEditando(p);
    setForm({
      tenantId: p.tenantId, nome: p.nome, sku: p.sku, categoria: p.categoria, subcategoria: p.subcategoria, descricao: p.descricao,
      fornecedor: p.fornecedor, marca: p.marca, preco: p.preco, precoPromocional: p.precoPromocional?.toString() ?? "",
      comissaoPercentual: p.comissaoPercentual, valorCusto: p.valorCusto, quantidade: p.quantidade, estoqueMinimo: p.estoqueMinimo,
      imagemPrincipal: p.imagemPrincipal, galeria: p.galeria.join("\n"), disponibilidadeTipo: p.disponibilidade.tipo,
      disponibilidadeValor: p.disponibilidade.valor, status: p.status,
    });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim() || !form.sku.trim()) return;
    setSalvando(true);
    const payload = {
      tenantId, nome: form.nome, sku: form.sku, categoria: form.categoria, subcategoria: form.subcategoria, descricao: form.descricao,
      fornecedor: form.fornecedor, marca: form.marca, preco: Number(form.preco) || 0,
      precoPromocional: form.precoPromocional ? Number(form.precoPromocional) : null,
      comissaoPercentual: Number(form.comissaoPercentual) || 0, valorCusto: Number(form.valorCusto) || 0,
      quantidade: Number(form.quantidade) || 0, estoqueMinimo: Number(form.estoqueMinimo) || 0,
      imagemPrincipal: form.imagemPrincipal, galeria: form.galeria.split("\n").map((s) => s.trim()).filter(Boolean),
      disponibilidade: { tipo: form.disponibilidadeTipo, valor: form.disponibilidadeValor }, status: form.status,
    };
    if (editando) await produtosService.update(editando.id, payload, user?.name ?? "Sistema");
    else await produtosService.create(payload, user?.name ?? "Sistema");
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (p: Produto) => { await produtosService.remove(p.id, user?.name ?? "Sistema"); carregar(); };

  const exportar = () => {
    const header = ["SKU", "Nome", "Categoria", "Preço", "Estoque", "Status"];
    const rows = filtrados.map((p) => [p.sku, p.nome, p.categoria, fmtBRL(p.preco), p.quantidade, p.status]);
    exportarCsv("produtos-marketplace", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketplacePageHeader
        title="Produtos"
        subtitle="Catálogo de produtos comercializados no Marketplace."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Produto</button>
          </>
        }
      />
      <MarketplaceTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Buscar</label>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou SKU..." className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Produtos" description={`${filtrados.length} produto(s) encontrado(s).`} accent="#0055FF">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">SKU</th>
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Categoria</th>
                <th className="px-4 py-2.5">Preço</th>
                <th className="px-4 py-2.5">Margem</th>
                <th className="px-4 py-2.5">Estoque</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum produto cadastrado.</td></tr>
              ) : filtrados.map((p) => (
                <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs text-[#3C82FF]">{p.sku}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <p className="font-semibold text-white">{p.nome}</p>
                    <p className="text-xs text-neutral-500">{p.marca}</p>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.categoria}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <p className="font-semibold text-emerald-400">{fmtBRL(p.precoPromocional ?? p.preco)}</p>
                    {p.precoPromocional != null && <p className="text-xs text-neutral-500 line-through">{fmtBRL(p.preco)}</p>}
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{margem(p.preco, p.valorCusto).toFixed(1)}%</td>
                  <td className="px-4 py-2.5 align-middle">
                    <span className={p.quantidade <= p.estoqueMinimo ? "text-red-400 font-semibold" : "text-neutral-300"}>{p.quantidade}</span>
                  </td>
                  <td className="px-4 py-2.5 align-middle"><StatusItemBadge status={p.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      <button onClick={() => abrirEdicao(p)} title="Editar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={13} /></button>
                      <button onClick={() => void remover(p)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Produto" : "Novo Produto"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Básicos</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Nome</label><input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">SKU</label><input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Categoria</label><input value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Subcategoria</label><input value={form.subcategoria} onChange={(e) => setForm({ ...form, subcategoria: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Fornecedor</label><input value={form.fornecedor} onChange={(e) => setForm({ ...form, fornecedor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Marca</label><input value={form.marca} onChange={(e) => setForm({ ...form, marca: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="sm:col-span-2 space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Descrição Completa</label><textarea rows={3} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Valores</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Preço (R$)</label><input type="number" min={0} step="0.01" value={form.preco} onChange={(e) => setForm({ ...form, preco: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Preço Promocional (R$)</label><input type="number" min={0} step="0.01" placeholder="—" value={form.precoPromocional} onChange={(e) => setForm({ ...form, precoPromocional: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Valor de Custo (R$)</label><input type="number" min={0} step="0.01" value={form.valorCusto} onChange={(e) => setForm({ ...form, valorCusto: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Comissão (%)</label><input type="number" min={0} max={100} value={form.comissaoPercentual} onChange={(e) => setForm({ ...form, comissaoPercentual: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Estoque</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Quantidade</label><input type="number" min={0} value={form.quantidade} onChange={(e) => setForm({ ...form, quantidade: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Estoque Mínimo</label><input type="number" min={0} value={form.estoqueMinimo} onChange={(e) => setForm({ ...form, estoqueMinimo: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusItem })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                    <option value="ATIVO">Ativo</option>
                    <option value="INATIVO">Inativo</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Imagens</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Imagem Principal (URL)</label><input value={form.imagemPrincipal} onChange={(e) => setForm({ ...form, imagemPrincipal: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
                <div className="space-y-1"><label className="text-[11px] uppercase tracking-[0.15em] text-neutral-400">Galeria (uma URL por linha)</label><textarea rows={2} value={form.galeria} onChange={(e) => setForm({ ...form, galeria: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" /></div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Disponibilidade</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
                  <select value={form.disponibilidadeTipo} onChange={(e) => setForm({ ...form, disponibilidadeTipo: e.target.value as TipoDisponibilidade, disponibilidadeValor: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                    <option value="TODA_REDE">Toda Rede</option>
                    <option value="FRANQUIA">Franquia Específica</option>
                    <option value="CIDADE">Cidade Específica</option>
                  </select>
                </div>
                {form.disponibilidadeTipo !== "TODA_REDE" && (
                  <div className="space-y-2.5">
                    <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">{form.disponibilidadeTipo === "FRANQUIA" ? "Tenant ID da Franquia" : "Cidade"}</label>
                    <input value={form.disponibilidadeValor} onChange={(e) => setForm({ ...form, disponibilidadeValor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
                  </div>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.sku.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Produto"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ProdutosPage;
