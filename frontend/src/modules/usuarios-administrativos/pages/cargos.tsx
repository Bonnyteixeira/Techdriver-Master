import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Copy, Trash2, Briefcase, ShieldAlert } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import {
  listarCargos, criarCargo, atualizarCargo, duplicarCargo, removerCargo,
  AdminCargo, NivelHierarquico, NIVEIS_HIERARQUICOS,
} from "../../../services/admin-cargos.service";
import { listarTenants, Tenant } from "../../../services/tenants.service";
import { listarUsuarios } from "../../../services/users.service";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import PermissoesTree from "../../../components/PermissoesTree";
import { PermissoesState, permissoesVazias, contarPermissoesAtivas } from "../../../lib/modulosPermissao";

const PODE_GERENCIAR: string[] = ["MASTER_ADMIN", "SUPER_ADMIN"];

interface FormCargo {
  nome: string; descricao: string; nivelHierarquico: NivelHierarquico;
}
const FORM_VAZIO: FormCargo = { nome: "", descricao: "", nivelHierarquico: "Operacional" };

const SectionCard: React.FC<{ title: string; description?: string; children: React.ReactNode }> = ({ title, description, children }) => (
  <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
    <h2 className="text-lg font-semibold text-white">{title}</h2>
    {description && <p className="mt-1 text-sm text-neutral-400">{description}</p>}
    <div className="mt-3.5">{children}</div>
  </div>
);

const FuncoesCargos: React.FC = () => {
  const { user } = useAuth();
  const meuRole = user?.role ?? "";
  const podeGerenciar = PODE_GERENCIAR.includes(meuRole);

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [cargos, setCargos] = useState<AdminCargo[]>([]);
  const [qtdPorCargo, setQtdPorCargo] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormCargo>(FORM_VAZIO);
  const [permissoes, setPermissoes] = useState<PermissoesState>(permissoesVazias());

  useEffect(() => { listarTenants().then((list) => { setTenants(list); if (list.length && !tenantId) setTenantId(list[0].id); }).catch(() => setTenants([])); }, []);

  const carregar = () => {
    if (!tenantId) { setCargos([]); setLoading(false); return; }
    setLoading(true);
    Promise.all([listarCargos(tenantId), listarUsuarios({ tenantId, limit: 500 })])
      .then(([c, usuarios]) => {
        setCargos(c);
        const contagem = new Map<string, number>();
        usuarios.data.forEach((u: any) => { if (u.cargoId) contagem.set(u.cargoId, (contagem.get(u.cargoId) ?? 0) + 1); });
        setQtdPorCargo(contagem);
      })
      .finally(() => setLoading(false));
  };
  useEffect(carregar, [tenantId]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setPermissoes(permissoesVazias()); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (c: AdminCargo) => {
    setForm({ nome: c.nome, descricao: c.descricao ?? "", nivelHierarquico: c.nivelHierarquico });
    setPermissoes(c.permissoesPadrao);
    setEditandoId(c.id);
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!form.nome.trim() || !tenantId) return;
    const payload = { nome: form.nome.trim(), descricao: form.descricao.trim() || undefined, nivelHierarquico: form.nivelHierarquico, permissoesPadrao: permissoes };
    if (editandoId) await atualizarCargo(editandoId, payload);
    else await criarCargo(tenantId, payload);
    setModalAberto(false);
    carregar();
  };

  const duplicar = async (c: AdminCargo) => { await duplicarCargo(c.id); carregar(); };

  const remover = async (c: AdminCargo) => {
    if (!window.confirm(`Excluir o cargo "${c.nome}"?`)) return;
    await removerCargo(c.id).catch(() => alert("Não foi possível excluir — verifique se algum usuário ainda usa este cargo."));
    carregar();
  };

  if (!podeGerenciar) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 p-16 text-center text-white">
        <ShieldAlert size={32} className="text-amber-400" />
        <p className="text-lg font-semibold">Acesso restrito</p>
        <p className="max-w-md text-sm text-neutral-400">Gestão de Funções e Cargos é uma área da Matriz — disponível para Admin Master e Super Admin.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-2xl font-bold">Funções e Cargos</h1>
          <p className="mt-1 text-sm text-neutral-400">Cargos por franquia, com permissões padrão de módulos e subpáginas.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="rounded-xl border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#0055FF]">
            {tenants.length === 0 && <option value="">Nenhuma franquia cadastrada</option>}
            {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button onClick={abrirNovo} disabled={!tenantId} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
            <Plus size={16} /> Novo Cargo
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          <p className="col-span-full py-10 text-center text-neutral-500">Carregando...</p>
        ) : cargos.length === 0 ? (
          <p className="col-span-full py-10 text-center text-neutral-400">Nenhum cargo cadastrado para esta franquia.</p>
        ) : cargos.map((c) => {
          const { ativos, total } = contarPermissoesAtivas(c.permissoesPadrao);
          return (
            <SectionCard key={c.id} title={c.nome} description={c.descricao || undefined}>
              <div className="space-y-2 text-sm">
                <p className="flex items-center gap-1.5 text-neutral-400"><Briefcase size={13} /> Nível: <span className="text-neutral-200">{c.nivelHierarquico}</span></p>
                <p className="text-neutral-400">{qtdPorCargo.get(c.id) ?? 0} usuário(s) · {ativos}/{total} módulos habilitados</p>
              </div>
              <div className="mt-3.5 flex gap-1.5">
                <button onClick={() => abrirEdicao(c)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                <button onClick={() => void duplicar(c)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Copy size={14} /></button>
                <button onClick={() => void remover(c)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
              </div>
            </SectionCard>
          );
        })}
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Cargo" : "Novo Cargo"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome do Cargo *</label>
                <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
                <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nível Hierárquico</label>
                <select value={form.nivelHierarquico} onChange={(e) => setForm({ ...form, nivelHierarquico: e.target.value as NivelHierarquico })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {NIVEIS_HIERARQUICOS.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-3.5">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Permissões Padrão deste Cargo</p>
              <PermissoesTree value={permissoes} onChange={setPermissoes} />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FuncoesCargos;
