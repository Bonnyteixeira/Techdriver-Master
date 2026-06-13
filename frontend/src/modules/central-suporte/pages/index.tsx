import React, { useState, useEffect, useRef } from 'react';
import { LifeBuoy, Plus, MessageSquare, Clock, CheckCircle, AlertTriangle, RefreshCw, Send } from 'lucide-react';
import { supportService, SupportTicket, TicketMessage, TicketStats, TicketStatus, TicketPriority, TicketCategory } from '../../../services/support.service';

const PRIORITY_CONFIG: Record<TicketPriority, { label: string; color: string }> = {
  BAIXA: { label: 'Baixa', color: 'text-neutral-400' },
  MEDIA: { label: 'Média', color: 'text-blue-400' },
  ALTA: { label: 'Alta', color: 'text-yellow-400' },
  CRITICA: { label: 'Crítica', color: 'text-red-400' },
};

const STATUS_CONFIG: Record<TicketStatus, { label: string; color: string }> = {
  ABERTO: { label: 'Aberto', color: 'bg-blue-900/30 text-blue-300' },
  EM_ATENDIMENTO: { label: 'Em Atend.', color: 'bg-yellow-900/30 text-yellow-300' },
  AGUARDANDO_CLIENTE: { label: 'Aguard. Cliente', color: 'bg-purple-900/30 text-purple-300' },
  RESOLVIDO: { label: 'Resolvido', color: 'bg-green-900/30 text-green-300' },
  FECHADO: { label: 'Fechado', color: 'bg-neutral-800 text-neutral-400' },
};

const CATEGORIES: TicketCategory[] = ['OPERACIONAL', 'FINANCEIRO', 'TECNICO', 'JURIDICO', 'MARKETING', 'OUTRO'];
const PRIORITIES: TicketPriority[] = ['BAIXA', 'MEDIA', 'ALTA', 'CRITICA'];

const fmtDate = (d: string) => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export default function CentralSuporte() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [stats, setStats] = useState<TicketStats | null>(null);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [msgLoading, setMsgLoading] = useState(false);
  const [newMsg, setNewMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState<TicketStatus | ''>('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ subject: '', description: '', category: 'TECNICO' as TicketCategory, priority: 'MEDIA' as TicketPriority });
  const [saving, setSaving] = useState(false);
  const msgsEndRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    setLoading(true);
    const [t, s] = await Promise.all([
      supportService.list(statusFilter ? { status: statusFilter } : undefined).catch(() => []),
      supportService.getStats().catch(() => null),
    ]);
    setTickets(t);
    setStats(s);
    setLoading(false);
  };

  useEffect(() => { void load(); }, [statusFilter]);

  const openTicket = async (t: SupportTicket) => {
    setSelected(t);
    setMsgLoading(true);
    const msgs = await supportService.getMessages(t.id).catch(() => []);
    setMessages(msgs);
    setMsgLoading(false);
    setTimeout(() => msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  };

  const sendMsg = async () => {
    if (!selected || !newMsg.trim()) return;
    const msg = await supportService.addMessage(selected.id, newMsg.trim()).catch(() => null);
    if (msg) {
      setMessages(prev => [...prev, msg]);
      setNewMsg('');
      setTimeout(() => msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  };

  const handleCreate = async () => {
    if (!form.subject || !form.description) return;
    setSaving(true);
    const ticket = await supportService.create(form).catch(() => null);
    if (ticket) {
      setTickets(prev => [ticket, ...prev]);
      setShowForm(false);
      setForm({ subject: '', description: '', category: 'TECNICO', priority: 'MEDIA' });
    }
    setSaving(false);
  };

  const handleResolve = async (id: string) => {
    const note = window.prompt('Notas de resolução:');
    if (note === null) return;
    const updated = await supportService.resolve(id, note || 'Resolvido').catch(() => null);
    if (updated) {
      setTickets(prev => prev.map(t => t.id === id ? updated : t));
      if (selected?.id === id) setSelected(updated);
    }
  };

  const handleClose = async (id: string) => {
    const updated = await supportService.close(id).catch(() => null);
    if (updated) {
      setTickets(prev => prev.map(t => t.id === id ? updated : t));
      if (selected?.id === id) setSelected(updated);
    }
  };

  return (
    <div className="flex h-full text-white overflow-hidden">
      {/* Lista de Tickets */}
      <div className="w-80 flex-shrink-0 border-r border-neutral-800 bg-neutral-900 flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-neutral-800">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 font-semibold">
              <LifeBuoy size={18} className="text-blue-400" /> Central de Suporte
            </div>
            <button onClick={() => setShowForm(true)} className="p-1.5 bg-blue-600 hover:bg-blue-700 rounded-lg transition-all">
              <Plus size={14} />
            </button>
          </div>

          {stats && (
            <div className="grid grid-cols-3 gap-2 mb-3">
              <div className="bg-neutral-800 rounded-lg p-2 text-center">
                <div className="text-lg font-bold text-blue-400">{stats.abertos}</div>
                <div className="text-xs text-neutral-500">Abertos</div>
              </div>
              <div className="bg-neutral-800 rounded-lg p-2 text-center">
                <div className="text-lg font-bold text-yellow-400">{stats.emAtendimento}</div>
                <div className="text-xs text-neutral-500">Em Atend.</div>
              </div>
              <div className="bg-neutral-800 rounded-lg p-2 text-center">
                <div className={`text-lg font-bold ${stats.criticos > 0 ? 'text-red-400' : 'text-neutral-400'}`}>{stats.criticos}</div>
                <div className="text-xs text-neutral-500">Críticos</div>
              </div>
            </div>
          )}

          <div className="flex gap-1 flex-wrap">
            {(['', 'ABERTO', 'EM_ATENDIMENTO', 'RESOLVIDO'] as const).map(s => (
              <button key={s} onClick={() => setStatusFilter(s)}
                className={`px-2 py-1 text-xs rounded-full transition-all ${statusFilter === s ? 'bg-blue-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:bg-neutral-700'}`}>
                {s === '' ? 'Todos' : STATUS_CONFIG[s]?.label ?? s}
              </button>
            ))}
          </div>
        </div>

        {/* Novo Ticket Form */}
        {showForm && (
          <div className="p-4 border-b border-neutral-800 bg-neutral-950 space-y-3">
            <p className="text-sm font-medium">Novo Ticket</p>
            <input value={form.subject} onChange={e => setForm(p => ({ ...p, subject: e.target.value }))}
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm outline-none" placeholder="Assunto *" />
            <textarea value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm outline-none resize-none" rows={3} placeholder="Descrição do problema *" />
            <div className="grid grid-cols-2 gap-2">
              <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value as TicketCategory }))}
                className="bg-neutral-800 border border-neutral-700 rounded-lg px-2 py-1.5 text-xs text-white">
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={form.priority} onChange={e => setForm(p => ({ ...p, priority: e.target.value as TicketPriority }))}
                className="bg-neutral-800 border border-neutral-700 rounded-lg px-2 py-1.5 text-xs text-white">
                {PRIORITIES.map(p => <option key={p} value={p}>{PRIORITY_CONFIG[p].label}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <button onClick={handleCreate} disabled={saving} className="flex-1 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50">
                {saving ? 'Criando...' : 'Criar Ticket'}
              </button>
              <button onClick={() => setShowForm(false)} className="flex-1 py-1.5 text-xs bg-neutral-700 hover:bg-neutral-600 rounded-lg">Cancelar</button>
            </div>
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-4 text-neutral-500 text-sm animate-pulse">Carregando...</div>
          ) : tickets.length === 0 ? (
            <div className="p-4 text-neutral-500 text-sm text-center">Nenhum ticket encontrado</div>
          ) : tickets.map(t => (
            <button key={t.id} onClick={() => void openTicket(t)}
              className={`w-full text-left p-4 border-b border-neutral-800 transition-all ${selected?.id === t.id ? 'bg-blue-600/10 border-l-2 border-l-blue-500' : 'hover:bg-neutral-800'}`}>
              <div className="flex items-start justify-between gap-2 mb-1">
                <span className="text-sm font-medium truncate flex-1">{t.subject}</span>
                <span className={`text-xs px-1.5 py-0.5 rounded-full flex-shrink-0 ${STATUS_CONFIG[t.status]?.color}`}>{STATUS_CONFIG[t.status]?.label}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-neutral-500">
                <span className={PRIORITY_CONFIG[t.priority]?.color}>{PRIORITY_CONFIG[t.priority]?.label}</span>
                <span>·</span>
                <span>{t.category}</span>
                <span>·</span>
                <span>{fmtDate(t.createdAt)}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Ticket Detail */}
      <div className="flex-1 flex flex-col bg-neutral-950 min-w-0">
        {!selected ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center text-neutral-600">
              <LifeBuoy size={40} className="mx-auto mb-3" />
              <p className="text-sm">Selecione um ticket para ver o detalhe</p>
            </div>
          </div>
        ) : (
          <>
            {/* Ticket header */}
            <div className="p-4 border-b border-neutral-800 bg-neutral-900">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <h2 className="font-semibold truncate">{selected.subject}</h2>
                  <div className="flex items-center gap-3 text-xs text-neutral-400 mt-1">
                    <span className={`px-2 py-0.5 rounded-full ${STATUS_CONFIG[selected.status]?.color}`}>{STATUS_CONFIG[selected.status]?.label}</span>
                    <span className={PRIORITY_CONFIG[selected.priority]?.color}>{PRIORITY_CONFIG[selected.priority]?.label}</span>
                    <span>{selected.category}</span>
                    <span>#{selected.id.slice(0, 8)}</span>
                  </div>
                  <p className="text-sm text-neutral-400 mt-2">{selected.description}</p>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  {selected.status !== 'RESOLVIDO' && selected.status !== 'FECHADO' && (
                    <button onClick={() => void handleResolve(selected.id)} className="px-3 py-1.5 text-xs bg-green-700 hover:bg-green-600 rounded-lg flex items-center gap-1">
                      <CheckCircle size={12} /> Resolver
                    </button>
                  )}
                  {selected.status === 'RESOLVIDO' && (
                    <button onClick={() => void handleClose(selected.id)} className="px-3 py-1.5 text-xs bg-neutral-700 hover:bg-neutral-600 rounded-lg">Fechar</button>
                  )}
                </div>
              </div>
              {selected.slaDeadline && (
                <div className={`mt-2 flex items-center gap-1.5 text-xs ${new Date(selected.slaDeadline) < new Date() ? 'text-red-400' : 'text-neutral-500'}`}>
                  <Clock size={12} /> SLA: {fmtDate(selected.slaDeadline)}
                  {new Date(selected.slaDeadline) < new Date() && <AlertTriangle size={12} className="text-red-400" />}
                </div>
              )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {msgLoading ? (
                <div className="text-neutral-500 text-sm animate-pulse">Carregando mensagens...</div>
              ) : messages.length === 0 ? (
                <div className="text-center text-neutral-600 text-sm mt-8">Nenhuma mensagem ainda</div>
              ) : messages.map(m => (
                <div key={m.id} className={`flex flex-col max-w-[80%] ${m.isInternal ? 'ml-auto items-end' : 'items-start'}`}>
                  <div className={`px-4 py-2.5 rounded-2xl text-sm ${m.isInternal ? 'bg-blue-600 text-white rounded-br-sm' : 'bg-neutral-800 text-neutral-200 rounded-bl-sm'}`}>
                    {m.content}
                  </div>
                  <span className="text-xs text-neutral-600 mt-1 px-1">{m.authorName} · {fmtDate(m.createdAt)}</span>
                </div>
              ))}
              <div ref={msgsEndRef} />
            </div>

            {/* Message Input */}
            {selected.status !== 'FECHADO' && (
              <div className="p-4 border-t border-neutral-800 bg-neutral-900">
                <div className="flex gap-3 items-end">
                  <div className="flex-1">
                    <textarea
                      value={newMsg}
                      onChange={e => setNewMsg(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMsg(); } }}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-4 py-2.5 text-sm text-white outline-none resize-none"
                      placeholder="Digite sua resposta... (Enter para enviar)"
                      rows={2}
                    />
                  </div>
                  <button onClick={() => void sendMsg()} disabled={!newMsg.trim()}
                    className="p-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-xl transition-all">
                    <Send size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
