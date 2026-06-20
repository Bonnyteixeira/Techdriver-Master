import { useState, useCallback } from "react";
import { ArrowLeft, Send, MessageSquare, CheckCircle, Clock, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supportService } from "../../../../services/support.service";

const categorias = ["OPERACIONAL", "FINANCEIRO", "TECNICO", "OUTRO"] as const;
const prioridades = ["BAIXA", "MEDIA", "ALTA"] as const;

const SuporteSAC: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ subject: "", description: "", category: "OPERACIONAL" as typeof categorias[number], priority: "MEDIA" as typeof prioridades[number] });
  const [enviando, setEnviando] = useState(false);
  const [sucesso, setSucesso] = useState(false);
  const [erro, setErro] = useState("");

  const enviar = useCallback(async () => {
    if (!form.subject.trim() || !form.description.trim()) return;
    setEnviando(true);
    setErro("");
    try {
      await supportService.create(form);
      setSucesso(true);
      setForm({ subject: "", description: "", category: "OPERACIONAL", priority: "MEDIA" });
    } catch {
      setErro("Falha ao enviar ticket. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }, [form]);

  return (
    <div className="p-8 text-white space-y-6 max-w-2xl">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white transition-all">
        <ArrowLeft size={18} /> Voltar
      </button>

      <div>
        <h2 className="text-3xl font-bold">SAC — Suporte ao Passageiro</h2>
        <p className="text-neutral-400 text-sm mt-1">Abra um ticket de atendimento para o passageiro.</p>
      </div>

      {/* Info cards */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { icon: <Clock size={16} className="text-amber-400" />, label: "MÉDIA", tempo: "24h", desc: "Prazo de resposta" },
          { icon: <AlertCircle size={16} className="text-red-400" />, label: "ALTA", tempo: "8h", desc: "Urgências" },
          { icon: <CheckCircle size={16} className="text-green-400" />, label: "BAIXA", tempo: "72h", desc: "Dúvidas gerais" },
        ].map(c => (
          <div key={c.label} className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 text-center">
            <div className="flex justify-center mb-1">{c.icon}</div>
            <p className="text-xs text-neutral-400">{c.desc}</p>
            <p className="text-sm font-bold text-white">{c.tempo}</p>
            <p className="text-xs text-neutral-500">{c.label}</p>
          </div>
        ))}
      </div>

      {sucesso && (
        <div className="flex items-center gap-3 p-4 bg-green-900/20 border border-green-800/40 rounded-xl text-green-300">
          <CheckCircle size={18} />
          <div>
            <p className="font-semibold text-sm">Ticket aberto com sucesso!</p>
            <p className="text-xs opacity-80">Nossa equipe entrará em contato dentro do prazo da prioridade selecionada.</p>
          </div>
        </div>
      )}

      {erro && (
        <div className="flex items-center gap-3 p-4 bg-red-900/20 border border-red-800/40 rounded-xl text-red-300">
          <AlertCircle size={18} /> <p className="text-sm">{erro}</p>
        </div>
      )}

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <MessageSquare size={18} className="text-blue-400" />
          <h3 className="font-semibold text-white">Novo Ticket de Suporte</h3>
        </div>

        <div>
          <label className="block text-xs text-neutral-400 mb-1.5 font-medium uppercase tracking-wide">Assunto *</label>
          <input value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} placeholder="Descreva brevemente o problema..." className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-neutral-400 mb-1.5 font-medium uppercase tracking-wide">Categoria</label>
            <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value as typeof categorias[number] }))} className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500">
              {categorias.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-400 mb-1.5 font-medium uppercase tracking-wide">Prioridade</label>
            <select value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value as typeof prioridades[number] }))} className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500">
              {prioridades.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs text-neutral-400 mb-1.5 font-medium uppercase tracking-wide">Descrição detalhada *</label>
          <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Descreva o problema com o máximo de detalhes possível..." rows={5} className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none" />
        </div>

        <button
          onClick={enviar}
          disabled={enviando || !form.subject.trim() || !form.description.trim()}
          className="flex items-center justify-center gap-2 w-full py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
        >
          <Send size={15} /> {enviando ? "Enviando..." : "Abrir Ticket"}
        </button>
      </div>
    </div>
  );
};

export default SuporteSAC;
