import { useState } from "react";
import { MessageCircle, Send, Circle } from "lucide-react";

interface Conversa {
  id: string;
  nome: string;
  tipo: "PASSAGEIRO" | "MOTORISTA";
  ultimaMensagem: string;
  horario: string;
  naoLidas: number;
  online: boolean;
}

interface Msg {
  id: string;
  autor: "OPERADOR" | "USUARIO";
  texto: string;
  horario: string;
}

const conversas: Conversa[] = [
  { id: "c1", nome: "Ana Gomes",      tipo: "PASSAGEIRO", ultimaMensagem: "Cadê meu motorista?",          horario: "14:32", naoLidas: 2, online: true },
  { id: "c2", nome: "Carlos Silva",   tipo: "MOTORISTA",  ultimaMensagem: "Problema com app",              horario: "14:18", naoLidas: 1, online: true },
  { id: "c3", nome: "Maria Santos",   tipo: "PASSAGEIRO", ultimaMensagem: "Obrigada pela ajuda!",          horario: "13:55", naoLidas: 0, online: false },
  { id: "c4", nome: "Pedro Costa",    tipo: "MOTORISTA",  ultimaMensagem: "Corrida cancelada sem motivo",  horario: "13:40", naoLidas: 3, online: true },
  { id: "c5", nome: "Lúcia Martins",  tipo: "PASSAGEIRO", ultimaMensagem: "Quero reembolso",               horario: "13:20", naoLidas: 0, online: false },
];

const historicoMsg: Record<string, Msg[]> = {
  c1: [
    { id: "m1", autor: "USUARIO",   texto: "Olá, pedi uma corrida há 10 minutos e ainda não veio motorista.",    horario: "14:30" },
    { id: "m2", autor: "OPERADOR",  texto: "Olá Ana! Vou verificar o status da sua corrida agora.",              horario: "14:31" },
    { id: "m3", autor: "USUARIO",   texto: "Cadê meu motorista?",                                                horario: "14:32" },
  ],
  c2: [
    { id: "m1", autor: "USUARIO",   texto: "Meu app trava quando aceito corridas.",                              horario: "14:16" },
    { id: "m2", autor: "OPERADOR",  texto: "Olá Carlos! Pode nos dizer qual é a versão do seu aplicativo?",     horario: "14:17" },
    { id: "m3", autor: "USUARIO",   texto: "Problema com app",                                                   horario: "14:18" },
  ],
};

const ChatAtendimento: React.FC = () => {
  const [conversaSel, setConversaSel] = useState<string>("c1");
  const [novaMensagem, setNovaMensagem] = useState("");
  const [msgs, setMsgs] = useState(historicoMsg);

  const enviar = () => {
    if (!novaMensagem.trim()) return;
    const agora = new Date();
    const h = `${agora.getHours().toString().padStart(2, "0")}:${agora.getMinutes().toString().padStart(2, "0")}`;
    setMsgs(prev => ({
      ...prev,
      [conversaSel]: [...(prev[conversaSel] ?? []), { id: `m${Date.now()}`, autor: "OPERADOR", texto: novaMensagem, horario: h }],
    }));
    setNovaMensagem("");
  };

  const conv = conversas.find(c => c.id === conversaSel);
  const msgAtual = msgs[conversaSel] ?? [];

  return (
    <div className="flex flex-col gap-0 text-white h-[calc(100vh-8rem)]">
      <div className="mb-4">
        <h2 className="text-2xl font-bold">Atendimento por Chat</h2>
        <p className="text-neutral-400 text-sm mt-1">Chat interno com passageiros e motoristas.</p>
      </div>
      <div className="flex flex-1 gap-0 overflow-hidden rounded-xl border border-neutral-800">
        <div className="w-64 border-r border-neutral-800 flex flex-col overflow-y-auto bg-neutral-900">
          {conversas.map(c => (
            <button key={c.id} onClick={() => setConversaSel(c.id)} className={`w-full text-left px-3 py-3 border-b border-neutral-800/50 hover:bg-neutral-800/50 transition-all ${conversaSel === c.id ? "bg-neutral-800" : ""}`}>
              <div className="flex items-center justify-between mb-0.5">
                <div className="flex items-center gap-1.5">
                  <Circle size={6} className={c.online ? "text-green-400 fill-green-400" : "text-neutral-600 fill-neutral-600"} />
                  <span className="text-sm font-medium truncate">{c.nome}</span>
                </div>
                {c.naoLidas > 0 && <span className="flex-shrink-0 w-4 h-4 bg-blue-600 rounded-full text-[10px] font-bold text-white flex items-center justify-center">{c.naoLidas}</span>}
              </div>
              <span className={`text-xs px-1.5 py-0.5 rounded text-[10px] ${c.tipo === "PASSAGEIRO" ? "bg-blue-900/30 text-blue-400" : "bg-green-900/30 text-green-400"}`}>{c.tipo}</span>
              <p className="text-xs text-neutral-500 truncate mt-1">{c.ultimaMensagem}</p>
              <p className="text-[10px] text-neutral-600">{c.horario}</p>
            </button>
          ))}
        </div>
        <div className="flex-1 flex flex-col bg-neutral-950">
          {conv && (
            <div className="flex items-center gap-2 px-4 py-3 border-b border-neutral-800 bg-neutral-900">
              <MessageCircle size={14} className="text-blue-400" />
              <span className="font-medium text-sm">{conv.nome}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${conv.tipo === "PASSAGEIRO" ? "bg-blue-900/30 text-blue-400" : "bg-green-900/30 text-green-400"}`}>{conv.tipo}</span>
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {msgAtual.map(m => (
              <div key={m.id} className={`flex ${m.autor === "OPERADOR" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-xs px-3 py-2 rounded-xl text-sm ${m.autor === "OPERADOR" ? "bg-blue-600 text-white" : "bg-neutral-800 text-neutral-200"}`}>
                  <p>{m.texto}</p>
                  <p className="text-[10px] opacity-60 mt-0.5 text-right">{m.horario}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="px-4 py-3 border-t border-neutral-800 flex gap-2">
            <input value={novaMensagem} onChange={e => setNovaMensagem(e.target.value)} onKeyDown={e => e.key === "Enter" && enviar()} placeholder="Digite uma mensagem..." className="flex-1 px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500" />
            <button onClick={enviar} className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
              <Send size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatAtendimento;
