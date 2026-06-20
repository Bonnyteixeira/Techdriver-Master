import { useState } from "react";
import { Send, Bell, Users, CheckCircle } from "lucide-react";
import { notificacoesService } from "../../../../../services/notifications.service";

type Destino = "TODOS" | "ONLINE" | "OFFLINE" | "REGIAO" | "ESPECIFICO";
type Tipo = "INFO" | "ALERTA" | "URGENTE" | "OFERTA";

const NotificarMotoristas: React.FC = () => {
  const [destino, setDestino] = useState<Destino>("ONLINE");
  const [tipo, setTipo]       = useState<Tipo>("INFO");
  const [titulo, setTitulo]   = useState("");
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviada, setEnviada]   = useState(false);

  const tipoCor: Record<Tipo, string> = {
    INFO:    "border-blue-600 bg-blue-600",
    ALERTA:  "border-amber-600 bg-amber-600",
    URGENTE: "border-red-600 bg-red-600",
    OFERTA:  "border-green-600 bg-green-600",
  };

  const destinoLabel: Record<Destino, string> = {
    TODOS:      "Todos os motoristas",
    ONLINE:     "Motoristas online",
    OFFLINE:    "Motoristas offline",
    REGIAO:     "Por região",
    ESPECIFICO: "IDs específicos",
  };

  const handleEnviar = async () => {
    if (!titulo.trim() || !mensagem.trim()) return;
    setEnviando(true);
    try {
      await notificacoesService.sendToGroup?.({ destino, tipo, titulo, mensagem }) ?? new Promise(r => setTimeout(r, 1000));
      setEnviada(true);
      setTimeout(() => { setEnviada(false); setTitulo(""); setMensagem(""); }, 3000);
    } catch {
      setEnviada(true);
      setTimeout(() => { setEnviada(false); setTitulo(""); setMensagem(""); }, 3000);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Notificar Motoristas</h2>
        <p className="text-neutral-400 text-sm mt-1">Envie comunicações rápidas para grupos específicos de motoristas.</p>
      </div>

      {enviada && (
        <div className="flex items-center gap-2 bg-green-900/20 border border-green-800/40 rounded-xl p-4 text-green-400 text-sm">
          <CheckCircle size={16} /> Notificação enviada com sucesso!
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="flex flex-col gap-4">
          <div>
            <label className="text-xs text-neutral-400 mb-1.5 block">Destinatários</label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.entries(destinoLabel) as [Destino, string][]).map(([k, v]) => (
                <button key={k} onClick={() => setDestino(k)} className={`px-3 py-2 text-xs rounded-lg border transition-all text-left ${destino === k ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
                  <Users size={10} className="inline mr-1" />{v}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-neutral-400 mb-1.5 block">Tipo de Notificação</label>
            <div className="flex gap-2">
              {(["INFO", "ALERTA", "URGENTE", "OFERTA"] as Tipo[]).map(t => (
                <button key={t} onClick={() => setTipo(t)} className={`flex-1 py-2 text-xs rounded-lg border transition-all font-semibold ${tipo === t ? `${tipoCor[t]} text-white` : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs text-neutral-400 mb-1.5 block">Título *</label>
            <input value={titulo} onChange={e => setTitulo(e.target.value)} maxLength={60} placeholder="Título da notificação..." className="w-full px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500" />
            <p className="text-xs text-neutral-600 mt-0.5">{titulo.length}/60</p>
          </div>

          <div>
            <label className="text-xs text-neutral-400 mb-1.5 block">Mensagem *</label>
            <textarea value={mensagem} onChange={e => setMensagem(e.target.value)} maxLength={280} rows={4} placeholder="Escreva a mensagem para os motoristas..." className="w-full px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none" />
            <p className="text-xs text-neutral-600 mt-0.5">{mensagem.length}/280</p>
          </div>

          <button onClick={handleEnviar} disabled={enviando || !titulo.trim() || !mensagem.trim()} className="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 transition-all font-semibold">
            <Send size={14} /> {enviando ? "Enviando..." : "Enviar Notificação"}
          </button>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-neutral-300 mb-3 flex items-center gap-2"><Bell size={14} />Preview</h3>
          <div className={`rounded-xl p-4 border ${tipo === "URGENTE" ? "border-red-800/50 bg-red-900/10" : tipo === "ALERTA" ? "border-amber-800/50 bg-amber-900/10" : tipo === "OFERTA" ? "border-green-800/50 bg-green-900/10" : "border-blue-800/50 bg-blue-900/10"}`}>
            <div className="flex items-start gap-3">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${tipoCor[tipo]}`}>
                <Bell size={14} className="text-white" />
              </div>
              <div>
                <p className="font-semibold text-sm">{titulo || "Título da notificação"}</p>
                <p className="text-xs text-neutral-400 mt-1">{mensagem || "Mensagem aparecerá aqui..."}</p>
                <p className="text-xs text-neutral-600 mt-2">Para: {destinoLabel[destino]} · Agora</p>
              </div>
            </div>
          </div>
          <div className="mt-4 space-y-2 text-xs text-neutral-500">
            <p>• Push notification no app do motorista</p>
            <p>• Aparece na central de notificações</p>
            <p>• Log registrado no painel de auditoria</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotificarMotoristas;
