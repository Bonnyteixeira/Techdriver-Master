import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Users, Sparkles, MessageSquare, UserPlus, Image as ImageIcon } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import {
  getConversations, getContacts, createGroup, updateGroup, addMember,
  Conversation, Contact, GroupPermissionMode,
} from "../../../../services/messaging.service";
import { GRUPOS_PADRAO } from "../../../../services/central-comunicacao.service";
import { useAuth } from "../../../../contexts/AuthContext";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, SectionCard } from "../../components/shared";
import { iniciais, fileToDataUrl } from "../conversas/utils";

// Auditoria Central de Comunicação (2026-09) — achado CRÍTICO fechado: a
// permissão do grupo agora é o campo real `Conversation.permissionMode`
// (persistido no backend, aplicado de verdade em todo envio de mensagem —
// ver MessagingService.sendMessage()), não mais um overlay em localStorage
// que só mudava o rótulo do card sem impedir ninguém de escrever.
const PERMISSAO_LABEL: Record<GroupPermissionMode, string> = {
  TODOS: "Todos podem escrever",
  ADMINS: "Somente Administradores",
  LEITURA: "Somente Leitura",
};

const Grupos: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [grupos, setGrupos] = useState<Conversation[]>([]);
  const [contatos, setContatos] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [inicializando, setInicializando] = useState(false);
  const [modalAberto, setModalAberto] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [imagem, setImagem] = useState<string | null>(null);
  const [participantes, setParticipantes] = useState<Set<string>>(new Set());
  const [permissao, setPermissao] = useState<GroupPermissionMode>("TODOS");

  const carregar = () => {
    setLoading(true);
    Promise.all([getConversations(), getContacts()])
      .then(([convs, cont]) => { setGrupos(convs.filter((c) => c.type === "GROUP")); setContatos(cont); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, []);

  const gruposFaltando = useMemo(() => GRUPOS_PADRAO.filter((g) => !grupos.some((c) => c.name === g.nome)), [grupos]);

  const inicializarPadroes = async () => {
    setInicializando(true);
    try {
      const matriz = contatos.filter((c) => !c.tenantId).map((c) => c.id);
      for (const g of gruposFaltando) {
        await createGroup({ name: g.nome, description: g.descricao, memberIds: matriz });
      }
      setMensagem(`${gruposFaltando.length} grupo(s) padrão criado(s).`);
      carregar();
    } finally {
      setInicializando(false);
      setTimeout(() => setMensagem(null), 4000);
    }
  };

  const abrirNovo = () => { setNome(""); setDescricao(""); setImagem(null); setParticipantes(new Set()); setPermissao("TODOS"); setModalAberto(true); };

  const salvarGrupo = async () => {
    if (!nome.trim() || participantes.size === 0) return;
    const conv = await createGroup({ name: nome.trim(), description: descricao.trim() || undefined, memberIds: Array.from(participantes), permissionMode: permissao });
    if (imagem) await updateGroup(conv.id, { avatarUrl: imagem });
    setModalAberto(false);
    carregar();
  };

  const handleImagem = async (file: File) => setImagem(await fileToDataUrl(file));

  const adicionarMembroRapido = async (grupo: Conversation, contatoId: string) => {
    await addMember(grupo.id, contatoId);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralComunicacaoPageHeader
        title="Grupos"
        subtitle="Gerenciamento dos grupos e departamentos corporativos."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Grupo</button>}
      />
      <CentralComunicacaoTopNav />

      {mensagem && <div className="rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">{mensagem}</div>}

      {!loading && gruposFaltando.length > 0 && (
        <SectionCard title="Grupos Padrão" description="Canais corporativos criados automaticamente pelo sistema.">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-neutral-400">Faltam {gruposFaltando.length} grupo(s) padrão: {gruposFaltando.map((g) => g.nome).join(", ")}</p>
            <button onClick={() => void inicializarPadroes()} disabled={inicializando} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50">
              <Sparkles size={14} /> {inicializando ? "Criando..." : "Inicializar Grupos Padrão"}
            </button>
          </div>
        </SectionCard>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          <p className="col-span-full py-10 text-center text-sm text-neutral-500">Carregando grupos...</p>
        ) : grupos.length === 0 ? (
          <p className="col-span-full py-10 text-center text-sm text-neutral-400">Nenhum grupo criado ainda.</p>
        ) : grupos.map((g) => (
          <div key={g.id} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-sm font-semibold text-neutral-300">
                {g.avatarUrl ? <img src={g.avatarUrl} className="h-11 w-11 rounded-full object-cover" alt="" /> : iniciais(g.name ?? "G")}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{g.name}</p>
                <p className="flex items-center gap-1 text-xs text-neutral-500"><Users size={11} /> {g.memberCount} membros</p>
              </div>
            </div>
            {g.description && <p className="mt-2.5 line-clamp-2 text-xs text-neutral-400">{g.description}</p>}
            <span className="mt-2.5 inline-flex rounded-full border border-neutral-700 bg-neutral-800 px-2.5 py-0.5 text-[10px] font-semibold text-neutral-400">{PERMISSAO_LABEL[g.permissionMode ?? "TODOS"]}</span>
            <div className="mt-3 flex gap-2">
              <button onClick={() => navigate(`/central-comunicacao/conversas?abrir=${g.id}`)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#0055FF] hover:text-white">
                <MessageSquare size={13} /> Abrir Conversa
              </button>
              <select
                onChange={(e) => { if (e.target.value) void adicionarMembroRapido(g, e.target.value); e.target.value = ""; }}
                defaultValue=""
                className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-neutral-300 outline-none focus:border-blue-500"
                title="Adicionar membro"
              >
                <option value="" disabled><UserPlus size={12} /> +</option>
                {contatos.filter((c) => c.id !== user?.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Novo Grupo</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <label className="flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full border border-dashed border-neutral-700 bg-neutral-800 text-neutral-500 hover:border-[#0055FF] hover:text-[#0055FF]">
                {imagem ? <img src={imagem} className="h-14 w-14 rounded-full object-cover" alt="" /> : <ImageIcon size={18} />}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImagem(f); }} />
              </label>
              <div className="flex-1 space-y-1">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
                <input value={nome} onChange={(e) => setNome(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>

            <div className="space-y-1">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Permissões</label>
              <select value={permissao} onChange={(e) => setPermissao(e.target.value as GroupPermissionMode)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {(Object.keys(PERMISSAO_LABEL) as GroupPermissionMode[]).map((p) => <option key={p} value={p}>{PERMISSAO_LABEL[p]}</option>)}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Participantes * ({participantes.size} selecionados)</label>
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-neutral-700 bg-neutral-950 p-2">
                {contatos.filter((c) => c.id !== user?.id).map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-neutral-300 hover:bg-neutral-900">
                    <input
                      type="checkbox"
                      checked={participantes.has(c.id)}
                      onChange={(e) => setParticipantes((prev) => { const next = new Set(prev); if (e.target.checked) next.add(c.id); else next.delete(c.id); return next; })}
                    />
                    {c.name} <span className="text-xs text-neutral-500">({c.email})</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!nome.trim() || participantes.size === 0} onClick={() => void salvarGrupo()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Criar Grupo</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Grupos;
