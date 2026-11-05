import React, { useState } from "react";
import { Plus, Pencil, Trash2, PackageSearch } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { LostItemCategory, lostItemCategoriesService } from "../../../../services/support.service";
import { SectionCard, SuportePageHeader, SuporteTopNav, TenantSelectField } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";
import { settingsService } from "../../../../services/settings.service";
import NumberInput from "../../../../components/ui/number-input";

const FORM_VAZIO = { tenantId: "", nome: "" };

// F7-09 — taxa de devolução cobrada quando o passageiro pede ENTREGA do
// objeto esquecido (paga ao motorista na entrega). Preço é da franquia: o
// franqueado grava na própria configuração; a Matriz grava o default da rede
// (vale para franquia sem taxa própria). Mesma chave lida pelo backend em
// SupportService.taxaDevolucaoCents — o app nunca envia o valor.
const CHAVE_TAXA_DEVOLUCAO = "LOST_ITEM_DELIVERY_FEE_CENTS";
const TAXA_DEVOLUCAO_MAX_REAIS = 500;

const TaxaDevolucaoCard: React.FC<{ isMaster: boolean }> = ({ isMaster }) => {
  const [reais, setReais] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  useCarregamento(() => settingsService.getAll().then((cfg) => {
    const cents = Number(cfg[CHAVE_TAXA_DEVOLUCAO] ?? 0);
    setReais(Number.isFinite(cents) ? cents / 100 : 0);
  }), []);

  const salvar = async () => {
    if (reais < 0 || reais > TAXA_DEVOLUCAO_MAX_REAIS) {
      setMensagem(`Informe um valor entre R$ 0 e R$ ${TAXA_DEVOLUCAO_MAX_REAIS}.`);
      return;
    }
    setSalvando(true);
    try {
      await settingsService.update({ [CHAVE_TAXA_DEVOLUCAO]: String(Math.round(reais * 100)) });
      setMensagem("Taxa de devolução salva.");
    } catch {
      setMensagem("Não foi possível salvar a taxa agora.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <SectionCard
      title="Taxa de devolução (entrega)"
      description={isMaster
        ? "Default da rede — vale para franquias sem taxa própria. Cobrada só quando o passageiro pede entrega; vai 100% para o motorista."
        : "Cobrada só quando o passageiro pede entrega do objeto; paga 100% ao motorista na entrega. Vazio = sem taxa."}
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-2.5">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor (R$)</label>
          <NumberInput value={reais} onChange={setReais} placeholder="0,00" className="w-40 rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        <button type="button" disabled={salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar taxa"}</button>
        {mensagem && <p className="text-sm text-neutral-400">{mensagem}</p>}
      </div>
    </SectionCard>
  );
};

const CategoriasObjetoPerdidoPage: React.FC = () => {
  const rede = useRedeVisao();
  const [itens, setItens] = useState<LostItemCategory[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<LostItemCategory | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const { loading, recarregar: carregar } = useCarregamento(() => {
    return lostItemCategoriesService.list(rede.tenantId).then(setItens);
  }, [rede.tenantId]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (c: LostItemCategory) => { setEditando(c); setForm({ tenantId: c.tenantId ?? "", nome: c.nome }); setModalAberto(true); };

  const salvar = async () => {
    const alvoTenant = rede.isMaster ? (form.tenantId || null) : rede.tenantId;
    if (!form.nome.trim()) return;
    setSalvando(true);
    if (editando) await lostItemCategoriesService.update(editando.id, { nome: form.nome });
    else await lostItemCategoriesService.create({ nome: form.nome, ordem: itens.length }, alvoTenant);
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const alternarAtivo = async (c: LostItemCategory) => { await lostItemCategoriesService.update(c.id, { ativo: !c.ativo }); carregar(); };
  const remover = async (c: LostItemCategory) => { await lostItemCategoriesService.remove(c.id); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Categorias de Objeto Perdido"
        subtitle="Categorias exibidas na tela 'Objetos Perdidos' do app passageiro — usadas para classificar o tipo de item esquecido na corrida."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Categoria</button>}
      />
      <SuporteTopNav />

      <TaxaDevolucaoCard isMaster={rede.isMaster} />

      <SectionCard title="Categorias" description={`${itens.length} categoria(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : itens.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-neutral-500">
            <PackageSearch size={28} />
            <p className="text-sm">Nenhuma categoria cadastrada.</p>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {itens.sort((a, b) => a.ordem - b.ordem).map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
                <div>
                  <p className="font-semibold text-white">{c.nome}</p>
                  <p className="text-xs text-neutral-500">{c.tenantId ? "Só desta franquia" : "Rede inteira"}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => void alternarAtivo(c)} className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${c.ativo ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>
                    {c.ativo ? "Ativa" : "Inativa"}
                  </button>
                  <button onClick={() => abrirEdicao(c)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                  <button onClick={() => void remover(c)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editando ? "Editar Categoria" : "Nova Categoria"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            {!editando && <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} label="Franquia (vazio = rede inteira)" />}
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome (exibido no app)</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Celular" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CategoriasObjetoPerdidoPage;
