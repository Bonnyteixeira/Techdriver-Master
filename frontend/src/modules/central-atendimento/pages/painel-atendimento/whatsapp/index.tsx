import { useState } from "react";
import { Send, CheckCheck, Circle } from "lucide-react";

interface ConversaWA {
  id: string;
  nome: string;
  numero: string;
  tipo: "PASSAGEIRO" | "MOTORISTA";
  ultimaMensagem: string;
  horario: string;
  naoLidas: number;
  online: boolean;
}

interface MsgWA {
  id: string;
  autor: "OPERADOR" | "USUARIO";
  texto: string;
  horario: string;
  lida: boolean;
}

const conversas: ConversaWA[] = [
  { id: "w1", nome: "Ana Gomes",      numero: "+55 31 98888-1234", tipo: "PASSAGEIRO", ultimaMensagem: "Meu motorista sumiu!", horario: "14:35", naoLidas: 3, online: true },
  { id: "w2", nome: "Carlos Lima",    numero: "+55 11 97777-5678", tipo: "MOTORISTA",  ultimaMensagem: "Não consigo aceitar", horario: "14:20", naoLidas: 1, online: true },
  { id: "w3", nome: "Pedro Costa",    numero: "+55 81 96666-9012", tipo: "PASSAGEIRO", ultimaMensagem: "Obrigado!",           horario: "13:50", naoLidas: 0, online: false },
  { id: "w4", nome: "Lucia Martins",  numero: "+55 85 95555-3456", tipo: "PASSAGEIRO", ultimaMensagem: "Quando chega?",      horario: "13:30", naoLidas: 2, online: true },
];

const historicoWA: Record<string, MsgWA[]> = {
  w1: [
    { id: "m1", autor: "USUARIO",  texto: "Olá! Pedi uma corrida e está em busca há 15 min.",           horario: "14:32", lida: true },
    { id: "m2", autor: "OPERADOR", texto: "Olá Ana! Verificando para você agora. 😊",                   horario: "14:33", lida: true },
    { id: "m3", autor: "USUARIO",  texto: "Ok obrigada",                                                horario: "14:34", lida: true },
    { id: "m4", autor: "USUARIO",  texto: "Meu motorista sumiu!",                                       horario: "14:35", lida: false },
  ],
};

const WhatsAppAtendimento: React.FC = () => {
  const [conversaSel, setConversaSel] = useState("w1");
  const [novaMensagem, setNovaMensagem] = useState("");
  const [msgs, setMsgs] = useState(historicoWA);

  const enviar = () => {
    if (!novaMensagem.trim()) return;
    const agora = new Date();
    const h = `${agora.getHours().toString().padStart(2, "0")}:${agora.getMinutes().toString().padStart(2, "0")}`;
    setMsgs(prev => ({
      ...prev,
      [conversaSel]: [...(prev[conversaSel] ?? []), { id: `m${Date.now()}`, autor: "OPERADOR", texto: novaMensagem, horario: h, lida: false }],
    }));
    setNovaMensagem("");
  };

  const conv = conversas.find(c => c.id === conversaSel);
  const msgAtual = msgs[conversaSel] ?? [];

  return (
    <div className="flex flex-col gap-0 text-white h-[calc(100vh-8rem)]">
      <div className="mb-4">
        <h2 className="text-2xl font-bold">Atendimento via WhatsApp</h2>
        <p className="text-neutral-400 text-sm mt-1">Conversas de suporte via WhatsApp integrado.</p>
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
                {c.naoLidas > 0 && <span className="flex-shrink-0 w-4 h-4 bg-green-600 rounded-full text-[10px] font-bold text-white flex items-center justify-center">{c.naoLidas}</span>}
              </div>
              <p className="text-[10px] text-neutral-600">{c.numero}</p>
              <span className={`text-xs px-1.5 py-0.5 rounded text-[10px] ${c.tipo === "PASSAGEIRO" ? "bg-blue-900/30 text-blue-400" : "bg-green-900/30 text-green-400"}`}>{c.tipo}</span>
              <p className="text-xs text-neutral-500 truncate mt-1">{c.ultimaMensagem}</p>
              <p className="text-[10px] text-neutral-600">{c.horario}</p>
            </button>
          ))}
        </div>
        <div className="flex-1 flex flex-col bg-neutral-950" style={{ backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(255,255,255,0.01) 10px, rgba(255,255,255,0.01) 11px)" }}>
          {conv && (
            <div className="flex items-center gap-2 px-4 py-3 border-b border-neutral-800 bg-neutral-900">
              <div className="w-7 h-7 rounded-full bg-green-900/30 border border-green-800/40 flex items-center justify-center">
                <span className="text-xs font-bold text-green-400">{conv.nome[0]}</span>
              </div>
              <div>
                <span className="font-medium text-sm block">{conv.nome}</span>
                <span className="text-[10px] text-neutral-600">{conv.numero}</span>
              </div>
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {msgAtual.map(m => (
              <div key={m.id} className={`flex ${m.autor === "OPERADOR" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-xs px-3 py-2 rounded-xl text-sm shadow ${m.autor === "OPERADOR" ? "bg-green-700 text-white rounded-br-none" : "bg-neutral-800 text-neutral-200 rounded-bl-none"}`}>
                  <p>{m.texto}</p>
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <span className="text-[10px] opacity-60">{m.horario}</span>
                    {m.autor === "OPERADOR" && <CheckCheck size={10} className={m.lida ? "text-blue-300" : "opacity-40"} />}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="px-4 py-3 border-t border-neutral-800 flex gap-2 bg-neutral-900">
            <input value={novaMensagem} onChange={e => setNovaMensagem(e.target.value)} onKeyDown={e => e.key === "Enter" && enviar()} placeholder="Mensagem..." className="flex-1 px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-full focus:outline-none focus:border-green-600" />
            <button onClick={enviar} className="w-9 h-9 bg-green-600 text-white rounded-full flex items-center justify-center hover:bg-green-500 transition-all">
              <Send size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WhatsAppAtendimento;
