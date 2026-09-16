import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, User, Users, UserCheck, Building2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import {
  usuariosContabeisService, UsuarioContabil, StatusUsuarioContabil,
  escritoriosContabeisService, EscritorioContabil,
} from "../../../../services/contabilidade-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, StatTile, formatTelefone } from "../../components/shared";

interface FormUsuario { escritorioId: string; nome: string; cargo: string; email: string; telefone: string; status: StatusUsuarioContabil; }
const FORM_VAZIO: FormUsuario = { escritorioId: "", nome: "", cargo: "", email: "", telefone: "", status: "ATIVO" };

const UsuariosContabeis: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";

  const [usuarios, setUsuarios] = useState<UsuarioContabil[]>([]);
  const [escritorios, setEscritorios] = useState<EscritorioContabil[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormUsuario>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    Promise.all([usuariosContabeisService.list(rede.tenantId), escritoriosContabeisService.list(rede.tenantId)])
      .then(([u, e]) => { setUsuarios(u); setEscritorios(e); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const nomeEscritorio = useMemo(() => new Map(escritorios.map((e) => [e.id, e.nomeFantasia])), [escritorios]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (u: UsuarioContabil) => { setForm({ escritorioId: u.escritorioId, nome: u.nome, cargo: u.cargo, email: u.email, telefone: u.telefone, status: u.status }); setEditandoId(u.id); setModalAberto(true); };

  const salvar = async () => {
    if (!form.nome.trim() || !form.escritorioId) return;
    const escritorioNome = nomeEscritorio.get(form.escritorioId) ?? "";
    const payload = { escritorioId: form.escritorioId, nome: form.nome.trim(), cargo: form.cargo.trim(), email: form.email.trim(), telefone: form.telefone, status: form.status };
    if (editandoId) await usuariosContabeisService.update(editandoId, payload, autor, escritorioNome);
    else await usuariosContabeisService.create({ ...payload, tenantId: rede.tenantId ?? "" }, autor, escritorioNome);
    setModalAberto(false);
    carregar();
  };

  const remover = async (u: UsuarioContabil) => {
    if (!window.confirm(`Excluir o usuário contábil "${u.nome}"?`)) return;
    await usuariosContabeisService.remove(u.id, autor, nomeEscritorio.get(u.escritorioId) ?? "");
    carregar();
  };

  const ativos = usuarios.filter((u) => u.status === "ATIVO").length;

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader
        title="Usuários Contábeis"
        subtitle="Equipe de contadores, analistas e auxiliares de cada escritório."
        actions={<button onClick={abrirNovo} disabled={escritorios.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Plus size={16} /> Novo Usuário Contábil</button>}
      />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <StatTile icon={<Users size={18} />} label="Usuários Contábeis" value={loading ? "—" : usuarios.length} accent="#3C82FF" />
        <StatTile icon={<UserCheck size={18} />} label="Ativos" value={loading ? "—" : ativos} accent="#22C55E" />
        <StatTile icon={<User size={18} />} label="Inativos" value={loading ? "—" : usuarios.length - ativos} accent="#A3A3A3" />
        <StatTile icon={<Building2 size={18} />} label="Escritórios Vinculados" value={loading ? "—" : escritorios.length} accent="#A855F7" />
      </div>

      {escritorios.length === 0 && !loading && (
        <div className="rounded-xl border border-amber-800/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-300">Cadastre um Escritório Contábil antes de adicionar usuários.</div>
      )}

      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Escritório</th>
              <th className="px-4 py-3">Cargo</th>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : usuarios.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum usuário contábil cadastrado.</td></tr>
            ) : usuarios.map((u) => (
              <tr key={u.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 font-semibold text-white"><User size={13} className="text-neutral-500" /> {u.nome}</span></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{nomeEscritorio.get(u.escritorioId) ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{u.cargo || "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{u.email}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{u.telefone}</td>
                <td className="px-4 py-2.5 align-middle">
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${u.status === "ATIVO" ? "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" : "text-neutral-400 bg-neutral-800 border-neutral-700"}`}>{u.status === "ATIVO" ? "Ativo" : "Inativo"}</span>
                </td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex gap-1.5">
                    <button onClick={() => abrirEdicao(u)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                    <button onClick={() => void remover(u)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-neutral-500">{fmtDate(new Date())} · {usuarios.length} usuário(s) contábil(is) cadastrado(s)</p>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Usuário Contábil" : "Novo Usuário Contábil"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Escritório *</label>
              <select value={form.escritorioId} onChange={(e) => setForm({ ...form, escritorioId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Selecione</option>
                {escritorios.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cargo</label>
                <input value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} placeholder="Contador, Analista..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusUsuarioContabil })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="ATIVO">Ativo</option>
                  <option value="INATIVO">Inativo</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">E-mail *</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone</label>
                <input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: formatTelefone(e.target.value) })} placeholder="(17) 98888-8888" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.escritorioId} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UsuariosContabeis;
