import React, { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { ShieldAlert, KeyRound, Plus, Search, Trash2, Edit3, MoreHorizontal, Sparkles } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import {
  listarUsuarios, criarUsuario, atualizarUsuario, removerUsuario,
  AdminUser, UserRole, UserStatus, ROLES_ADMINISTRATIVOS,
} from "../../../services/users.service";
import { listarTenants, Tenant } from "../../../services/tenants.service";
import { listarCargos, AdminCargo } from "../../../services/admin-cargos.service";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import PermissoesTree from "../../../components/PermissoesTree";
import { PermissoesState, permissoesVazias, clonarPermissoes, temAlgumaPermissaoAtiva } from "../../../lib/modulosPermissao";
import { fmtDateTime } from "../../../lib/utils";

const PODE_VER: UserRole[] = ["MASTER_ADMIN", "SUPER_ADMIN", "SUPPORT_ADMIN"];
const PODE_GERENCIAR: UserRole[] = ["MASTER_ADMIN", "SUPER_ADMIN"];

const STATUS_LABEL: Record<UserStatus, string> = { ATIVO: "Ativo", INATIVO: "Inativo", BLOQUEADO: "Bloqueado", PENDENTE: "Pendente" };
const STATUS_CLASS: Record<UserStatus, string> = {
  ATIVO: "bg-emerald-500/10 text-emerald-300",
  INATIVO: "bg-neutral-700/40 text-neutral-300",
  BLOQUEADO: "bg-red-500/10 text-red-300",
  PENDENTE: "bg-amber-500/10 text-amber-300",
};

const TopNav: React.FC = () => (
  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
    {[{ to: "/usuarios-administrativos", label: "Usuários", end: true }, { to: "/usuarios-administrativos/cargos", label: "Funções e Cargos", end: false }].map((t) => (
      <NavLink
        key={t.to}
        to={t.to}
        end={t.end}
        className={({ isActive }) =>
          `shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-all ${
            isActive ? "bg-[#0055FF] text-white border-[#0047DD]" : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-neutral-700"
          }`
        }
      >
        {t.label}
      </NavLink>
    ))}
  </div>
);

interface FormUsuario {
  name: string; email: string; phone: string; password: string; role: UserRole; tenantId: string; cargoId: string;
}
const FORM_VAZIO: FormUsuario = { name: "", email: "", phone: "", password: "", role: "TENANT_ADMIN", tenantId: "", cargoId: "" };

const UsuariosAdministrativos: React.FC = () => {
  const { user } = useAuth();
  const meuRole = (user?.role ?? "") as UserRole;
  const podeVer = PODE_VER.includes(meuRole);
  const podeGerenciar = PODE_GERENCIAR.includes(meuRole);
  const podeExcluir = meuRole === "MASTER_ADMIN";

  const [usuarios, setUsuarios] = useState<AdminUser[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [cargosDoTenant, setCargosDoTenant] = useState<AdminCargo[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filtroRole, setFiltroRole] = useState<UserRole | "TODOS">("TODOS");
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormUsuario>(FORM_VAZIO);
  const [permissoes, setPermissoes] = useState<PermissoesState>(permissoesVazias());
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    if (!podeVer) { setLoading(false); return; }
    setLoading(true);
    listarUsuarios({ role: filtroRole === "TODOS" ? undefined : filtroRole, limit: 200 })
      .then((res) => setUsuarios(res.data))
      .finally(() => setLoading(false));
  };
  useEffect(carregar, [podeVer, filtroRole]);
  useEffect(() => { if (podeVer) listarTenants().then(setTenants).catch(() => setTenants([])); }, [podeVer]);
  useEffect(() => {
    if (!form.tenantId) { setCargosDoTenant([]); return; }
    listarCargos(form.tenantId).then(setCargosDoTenant).catch(() => setCargosDoTenant([]));
  }, [form.tenantId]);

  const tenantNome = useMemo(() => new Map(tenants.map((t) => [t.id, t.name])), [tenants]);

  const filtrados = useMemo(() => {
    const termo = search.toLowerCase();
    return usuarios.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(termo));
  }, [usuarios, search]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setPermissoes(permissoesVazias()); setEditandoId(null); setErro(""); setModalAberto(true); };
  const abrirEdicao = (u: AdminUser) => {
    setForm({ name: u.name, email: u.email, phone: u.phone ?? "", password: "", role: u.role, tenantId: u.tenantId ?? "", cargoId: u.cargoId ?? "" });
    setPermissoes(u.permissoes ?? permissoesVazias());
    setEditandoId(u.id);
    setErro("");
    setModalAberto(true);
  };

  const carregarPermissoesPadrao = () => {
    const cargo = cargosDoTenant.find((c) => c.id === form.cargoId);
    if (cargo) setPermissoes(clonarPermissoes(cargo.permissoesPadrao));
  };

  const salvar = async () => {
    if (!form.name.trim() || !form.email.trim()) return;
    if (!editandoId && !form.password.trim()) { setErro("Senha é obrigatória para novo usuário."); return; }
    setSalvando(true);
    setErro("");
    const permissoesParaEnviar = temAlgumaPermissaoAtiva(permissoes) ? permissoes : null;
    try {
      if (editandoId) {
        await atualizarUsuario(editandoId, {
          name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() || undefined,
          role: form.role, tenantId: form.tenantId || undefined,
          cargoId: form.cargoId || null, permissoes: permissoesParaEnviar,
        });
      } else {
        await criarUsuario({
          name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() || undefined,
          password: form.password, role: form.role, tenantId: form.tenantId || undefined,
          cargoId: form.cargoId || undefined, permissoes: permissoesParaEnviar ?? undefined,
        });
      }
      setModalAberto(false);
      carregar();
    } catch (e: any) {
      setErro(e?.response?.data?.message ?? "Não foi possível salvar o usuário.");
    } finally {
      setSalvando(false);
    }
  };

  const alterarStatus = async (u: AdminUser, status: UserStatus) => {
    await atualizarUsuario(u.id, { status }).catch(() => null);
    carregar();
  };

  const excluir = async (u: AdminUser) => {
    if (!window.confirm(`Remover o acesso de "${u.name}"?`)) return;
    await removerUsuario(u.id).catch(() => null);
    carregar();
  };

  if (!podeVer) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 p-16 text-center text-white">
        <ShieldAlert size={32} className="text-amber-400" />
        <p className="text-lg font-semibold">Acesso restrito</p>
        <p className="max-w-md text-sm text-neutral-400">
          Gestão de usuários administrativos é uma área da Matriz — disponível para Admin Master, Super Admin e Admin Suporte.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-2xl font-bold">Usuários Administrativos</h1>
          <p className="mt-1 text-sm text-neutral-400">Contas com acesso ao Painel Master — Matriz e administradores de franquia.</p>
        </div>
        {podeGerenciar && (
          <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <Plus size={16} /> Novo Usuário
          </button>
        )}
      </div>

      <TopNav />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou e-mail"
            className="w-full rounded-xl border border-neutral-700 bg-neutral-950 py-2.5 pl-11 pr-4 text-sm text-white outline-none transition focus:border-[#0055FF]"
          />
        </div>
        <select
          value={filtroRole}
          onChange={(e) => setFiltroRole(e.target.value as UserRole | "TODOS")}
          className="rounded-xl border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#0055FF]"
        >
          <option value="TODOS">Todos os papéis</option>
          {ROLES_ADMINISTRATIVOS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Papel</th>
              <th className="px-4 py-3">Franquia</th>
              <th className="px-4 py-3">MFA</th>
              <th className="px-4 py-3">Último Acesso</th>
              <th className="px-4 py-3">Status</th>
              {podeGerenciar && <th className="px-4 py-3">Ações</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum usuário encontrado.</td></tr>
            ) : filtrados.map((u) => (
              <tr key={u.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{u.name}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{u.email}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{ROLES_ADMINISTRATIVOS.find((r) => r.value === u.role)?.label ?? u.role}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{u.tenantId ? (tenantNome.get(u.tenantId) ?? "—") : "Matriz"}</td>
                <td className="px-4 py-2.5 align-middle">
                  {u.mfaEnabled ? <KeyRound size={14} className="text-emerald-400" /> : <span className="text-neutral-600">—</span>}
                </td>
                <td className="px-4 py-2.5 align-middle text-neutral-500">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "Nunca acessou"}</td>
                <td className="px-4 py-2.5 align-middle">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLASS[u.status]}`}>{STATUS_LABEL[u.status]}</span>
                </td>
                {podeGerenciar && (
                  <td className="px-4 py-2.5 align-middle">
                    <DropdownMenu>
                      <DropdownMenuTrigger className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                        <MoreHorizontal size={16} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" sideOffset={8}>
                        <DropdownMenuItem onClick={() => abrirEdicao(u)}><Edit3 size={16} /> Editar</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {(["ATIVO", "INATIVO", "BLOQUEADO"] as UserStatus[]).filter((s) => s !== u.status).map((s) => (
                          <DropdownMenuItem key={s} onClick={() => void alterarStatus(u, s)}>Marcar como {STATUS_LABEL[s]}</DropdownMenuItem>
                        ))}
                        {podeExcluir && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-rose-400" onClick={() => void excluir(u)}><Trash2 size={16} /> Remover acesso</DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Usuário" : "Novo Usuário"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">E-mail *</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              {!editandoId && (
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Senha *</label>
                  <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Mín. 8 caracteres, com maiúscula, número e símbolo" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Papel *</label>
                  <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    {ROLES_ADMINISTRATIVOS.filter((r) => r.value !== "MASTER_ADMIN" || meuRole === "MASTER_ADMIN" || form.role === "MASTER_ADMIN").map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  {meuRole !== "MASTER_ADMIN" && <p className="mt-1 text-xs text-neutral-500">Só um Admin Master pode conceder o papel de Admin Master.</p>}
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Franquia</label>
                  <select value={form.tenantId} onChange={(e) => setForm({ ...form, tenantId: e.target.value, cargoId: "" })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="">Matriz (sem franquia)</option>
                    {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cargo</label>
                  <select value={form.cargoId} onChange={(e) => setForm({ ...form, cargoId: e.target.value })} disabled={!form.tenantId} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-50">
                    <option value="">Nenhum</option>
                    {cargosDoTenant.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Permissões de Módulos e Subpáginas</p>
                <button
                  type="button"
                  onClick={carregarPermissoesPadrao}
                  disabled={!form.cargoId}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#0055FF] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
                >
                  <Sparkles size={13} /> Carregar Permissões do Cargo
                </button>
              </div>
              <p className="mb-2.5 text-xs text-neutral-500">Sem nenhum módulo marcado, a conta não fica restrita — vale só o papel selecionado acima. Marcar aqui passa a limitar de verdade o acesso por módulo.</p>
              <PermissoesTree value={permissoes} onChange={setPermissoes} />
            </div>

            {erro && <p className="text-xs text-red-400">{erro}</p>}
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button
              type="button"
              disabled={salvando || !form.name.trim() || !form.email.trim() || (!editandoId && !form.password.trim())}
              onClick={() => void salvar()}
              className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50"
            >
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UsuariosAdministrativos;
