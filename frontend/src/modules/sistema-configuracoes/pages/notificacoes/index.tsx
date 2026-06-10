import { useState } from "react";
import { ArrowLeft, Bell, CheckCircle, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";

const historico = [
  { id: "NOT-001", titulo: "Manutenção programada",   tipo: "SISTEMA",    destinatario: "Todos os motoristas",  enviadoEm: "10/06/2026 08:00", lidas: 312 },
  { id: "NOT-002", titulo: "Novo bônus disponível",    tipo: "PROMOCAO",   destinatario: "Motoristas ativos",    enviadoEm: "09/06/2026 14:30", lidas: 289 },
  { id: "NOT-003", titulo: "Atualização do app",       tipo: "SISTEMA",    destinatario: "Todos os usuários",    enviadoEm: "08/06/2026 10:00", lidas: 540 },
  { id: "NOT-004", titulo: "Avaliação pendente",       tipo: "OPERACIONAL",destinatario: "Passageiro #4821",     enviadoEm: "07/06/2026 20:15", lidas: 1   },
];

const tipoColors: Record<string, string> = {
  SISTEMA:     "text-[#5599FF] bg-[#0055FF]/10 border-[#0055FF]/30",
  PROMOCAO:    "text-amber-400 bg-amber-900/20 border-amber-800/40",
  OPERACIONAL: "text-emerald-400 bg-emerald-900/20 border-emerald-800/40",
};

const Notificacoes = () => {
  const navigate = useNavigate();
  const [tab,     setTab]     = useState<"enviar" | "historico">("historico");
  const [titulo,  setTitulo]  = useState("");
  const [mensagem,setMensagem]= useState("");
  const [tipo,    setTipo]    = useState("SISTEMA");
  const [enviado, setEnviado] = useState(false);

  const handleEnviar = () => {
    if (!titulo || !mensagem) return;
    setEnviado(true);
    setTitulo(""); setMensagem("");
    setTimeout(() => setEnviado(false), 3000);
  };

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Notificações</h1>
        <p className="text-neutral-400 text-sm mt-1">Envio e histórico de notificações operacionais.</p>
      </div>

      <div className="flex gap-3">
        {(["historico", "enviar"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
              tab === t
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-[#0055FF] hover:text-white hover:border-[#0047DD]"
            }`}
          >
            {t === "historico" ? "Histórico" : "Nova Notificação"}
          </button>
        ))}
      </div>

      {tab === "historico" && (
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 bg-neutral-900/50">
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Título</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tipo</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Destinatário</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Enviado em</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Lidas</th>
              </tr>
            </thead>
            <tbody>
              {historico.map((n) => (
                <tr key={n.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 text-white font-medium">{n.titulo}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${tipoColors[n.tipo] ?? ""}`}>
                      {n.tipo}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{n.destinatario}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{n.enviadoEm}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{n.lidas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "enviar" && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 max-w-xl space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Título *</label>
            <input
              value={titulo} onChange={(e) => setTitulo(e.target.value)}
              placeholder="Título da notificação"
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Tipo</label>
            <select
              value={tipo} onChange={(e) => setTipo(e.target.value)}
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF]"
            >
              <option value="SISTEMA">Sistema</option>
              <option value="PROMOCAO">Promoção</option>
              <option value="OPERACIONAL">Operacional</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-400 font-medium">Mensagem *</label>
            <textarea
              value={mensagem} onChange={(e) => setMensagem(e.target.value)}
              rows={4} placeholder="Conteúdo da notificação..."
              className="px-3 py-2 bg-neutral-800 text-white border border-neutral-700 rounded-lg text-sm focus:outline-none focus:border-[#0055FF] resize-none"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleEnviar}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#0055FF] text-white text-sm font-semibold rounded-xl border border-[#0047DD] hover:bg-[#1A6BFF] transition-all"
            >
              <Send size={15} /> Enviar
            </button>
            {enviado && (
              <span className="flex items-center gap-1.5 text-emerald-400 text-sm font-medium">
                <CheckCircle size={15} /> Notificação enviada!
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Notificacoes;
