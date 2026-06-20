import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Bell, Send, CheckCircle, Users, Smartphone } from "lucide-react";

type Audiencia = "TODOS" | "PASSAGEIROS" | "MOTORISTAS" | "FRANQUEADOS";

interface CampanhaPush {
  id: string;
  titulo: string;
  corpo: string;
  audiencia: Audiencia;
  enviados: number;
  abertos: number;
  enviadaEm: string;
}

const campanhas: CampanhaPush[] = [
  { id: "push-1", titulo: "Promoção fim de semana",      corpo: "Desconto de 20% em corridas de sábado e domingo!",     audiencia: "PASSAGEIROS", enviados: 12450, abertos: 3240, enviadaEm: "08/06/2026 08:00" },
  { id: "push-2", titulo: "Nova área de atuação",        corpo: "Agora cobrindo o bairro Buritis em BH.",               audiencia: "MOTORISTAS",  enviados: 342,   abertos: 210,  enviadaEm: "05/06/2026 14:00" },
  { id: "push-3", titulo: "Atualização do app",          corpo: "Novo app disponível! Atualize agora para a v2.5.",      audiencia: "TODOS",       enviados: 18200, abertos: 9400, enviadaEm: "01/06/2026 09:00" },
  { id: "push-4", titulo: "Treinamento disponível",      corpo: "Novo módulo de treinamento no portal franqueado.",      audiencia: "FRANQUEADOS", enviados: 28,    abertos: 22,   enviadaEm: "28/05/2026 10:30" },
];

const audienciaCls: Record<Audiencia, string> = {
  TODOS:        "text-blue-400 bg-blue-900/20 border-blue-800/40",
  PASSAGEIROS:  "text-green-400 bg-green-900/20 border-green-800/40",
  MOTORISTAS:   "text-amber-400 bg-amber-900/20 border-amber-800/40",
  FRANQUEADOS:  "text-purple-400 bg-purple-900/20 border-purple-800/40",
};

const PushNotifications: React.FC = () => {
  const navigate = useNavigate();
  const [titulo, setTitulo] = useState("");
  const [corpo, setCorpo] = useState("");
  const [audiencia, setAudiencia] = useState<Audiencia>("TODOS");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const enviar = () => {
    if (!titulo || !corpo) return;
    setEnviando(true);
    setTimeout(() => {
      setEnviando(false);
      setEnviado(true);
      setTitulo("");
      setCorpo("");
      setTimeout(() => setEnviado(false), 3000);
    }, 1500);
  };

  const totalEnviados = campanhas.reduce((s, c) => s + c.enviados, 0);
  const totalAbertos  = campanhas.reduce((s, c) => s + c.abertos, 0);
  const taxaAbertura  = Math.round((totalAbertos / totalEnviados) * 100);

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"><ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span></button>

      <div className="flex items-center gap-3 mb-2">
        <Bell size={22} className="text-[#0055FF]" />
        <h1 className="text-3xl font-bold">Push Notifications</h1>
      </div>
      <p className="text-neutral-400 text-sm mb-8">Envie notificações push para passageiros, motoristas e franqueados.</p>

      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4"><div className="flex items-center gap-2 mb-1"><Send size={14} className="text-blue-400" /><p className="text-xs text-neutral-400">Total Enviados</p></div><p className="text-2xl font-bold text-blue-400">{totalEnviados.toLocaleString("pt-BR")}</p></div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4"><div className="flex items-center gap-2 mb-1"><Smartphone size={14} className="text-green-400" /><p className="text-xs text-neutral-400">Total Abertos</p></div><p className="text-2xl font-bold text-green-400">{totalAbertos.toLocaleString("pt-BR")}</p></div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4"><div className="flex items-center gap-2 mb-1"><Users size={14} className="text-amber-400" /><p className="text-xs text-neutral-400">Taxa de Abertura</p></div><p className="text-2xl font-bold text-amber-400">{taxaAbertura}%</p></div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold mb-4">Nova Notificação</h3>
          <div className="flex flex-col gap-3">
            <div>
              <label className="text-xs text-neutral-400 mb-1 block">Audiência</label>
              <div className="flex gap-2 flex-wrap">
                {(["TODOS", "PASSAGEIROS", "MOTORISTAS", "FRANQUEADOS"] as Audiencia[]).map(a => (
                  <button key={a} onClick={() => setAudiencia(a)} className={`px-2.5 py-1 text-xs rounded-lg border transition-all ${audiencia === a ? "bg-[#0055FF] border-[#0055FF] text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>{a}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-neutral-400 mb-1 block">Título</label>
              <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Título da notificação" maxLength={64} className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF]" />
            </div>
            <div>
              <label className="text-xs text-neutral-400 mb-1 block">Mensagem</label>
              <textarea value={corpo} onChange={e => setCorpo(e.target.value)} placeholder="Corpo da notificação..." maxLength={160} rows={3} className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] resize-none" />
              <p className="text-xs text-neutral-600 text-right mt-1">{corpo.length}/160</p>
            </div>
            <button onClick={enviar} disabled={!titulo || !corpo || enviando} className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0055FF] text-white rounded-xl text-sm font-semibold hover:bg-[#1A6BFF] disabled:opacity-40 transition-all">
              {enviando ? "Enviando..." : enviado ? <><CheckCircle size={14} /> Enviado!</> : <><Send size={14} /> Enviar Agora</>}
            </button>
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold mb-4">Histórico de Campanhas</h3>
          <div className="flex flex-col gap-3">
            {campanhas.map(c => {
              const taxa = Math.round((c.abertos / c.enviados) * 100);
              return (
                <div key={c.id} className="p-3 bg-neutral-800 border border-neutral-700 rounded-xl">
                  <div className="flex items-start justify-between mb-1">
                    <p className="text-sm font-medium">{c.titulo}</p>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${audienciaCls[c.audiencia]}`}>{c.audiencia}</span>
                  </div>
                  <p className="text-xs text-neutral-500 mb-2 truncate">{c.corpo}</p>
                  <div className="flex items-center gap-4 text-xs text-neutral-500">
                    <span>{c.enviados.toLocaleString("pt-BR")} enviados</span>
                    <span className="text-green-400">{taxa}% abertos</span>
                    <span className="ml-auto">{c.enviadaEm}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PushNotifications;
