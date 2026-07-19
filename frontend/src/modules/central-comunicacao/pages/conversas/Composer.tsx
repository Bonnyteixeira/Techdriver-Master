import React, { useRef, useState } from "react";
import { Send, Paperclip, Image as ImageIcon, Mic, Smile, Square, X } from "lucide-react";
import { Message } from "../../../../services/messaging.service";
import { fileToDataUrl, tamanhoDataUrl } from "./utils";

const EMOJIS = ["😀", "😂", "😍", "👍", "🙏", "🎉", "🔥", "😢", "😮", "❤️", "✅", "❌", "🚗", "📍", "⏰", "💰", "📎", "👏", "🤔", "🙌"];
const LIMITE_UPLOAD_BYTES = 8 * 1024 * 1024;

export interface ComposerProps {
  onEnviarTexto: (texto: string) => void;
  onEnviarArquivo: (dataUrl: string, fileName: string, type: "IMAGE" | "FILE") => void;
  onDigitando: (isTyping: boolean) => void;
  permitirAudios: boolean;
  permitirImagens: boolean;
  permitirArquivos: boolean;
  respondendo?: Message | null;
  onCancelarResposta?: () => void;
}

const Composer: React.FC<ComposerProps> = ({ onEnviarTexto, onEnviarArquivo, onDigitando, permitirAudios, permitirImagens, permitirArquivos, respondendo, onCancelarResposta }) => {
  const [texto, setTexto] = useState("");
  const [emojiAberto, setEmojiAberto] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const imagemInputRef = useRef<HTMLInputElement>(null);
  const arquivoInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const avisar = (msg: string) => { setErro(msg); setTimeout(() => setErro(null), 4000); };

  const enviar = () => {
    if (!texto.trim()) return;
    onEnviarTexto(texto.trim());
    setTexto("");
    onDigitando(false);
  };

  const onChangeTexto = (v: string) => {
    setTexto(v);
    onDigitando(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => onDigitando(false), 2000);
  };

  const handleArquivo = async (file: File, tipo: "IMAGE" | "FILE") => {
    if (file.size > LIMITE_UPLOAD_BYTES) { avisar("Arquivo muito grande — limite de 8 MB."); return; }
    const dataUrl = await fileToDataUrl(file);
    onEnviarArquivo(dataUrl, file.name, tipo);
  };

  const iniciarGravacao = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => chunksRef.current.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (tamanhoDataUrl(await fileToDataUrl(blob)) > LIMITE_UPLOAD_BYTES) { avisar("Áudio muito longo — tente algo mais curto."); return; }
        const dataUrl = await fileToDataUrl(blob);
        onEnviarArquivo(dataUrl, `audio-${Date.now()}.webm`, "FILE");
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setGravando(true);
    } catch {
      avisar("Não foi possível acessar o microfone.");
    }
  };

  const pararGravacao = () => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    setGravando(false);
  };

  return (
    <div className="border-t border-neutral-800 bg-neutral-900 p-3">
      {erro && <div className="mb-2 rounded-lg border border-red-800/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">{erro}</div>}

      {respondendo && (
        <div className="mb-2 flex items-center justify-between rounded-lg border-l-2 border-[#0055FF] bg-neutral-950 px-3 py-1.5 text-xs text-neutral-400">
          <span className="truncate">Respondendo: {respondendo.content}</span>
          <button onClick={onCancelarResposta} className="shrink-0 text-neutral-500 hover:text-white"><X size={13} /></button>
        </div>
      )}

      {emojiAberto && (
        <div className="mb-2 grid grid-cols-10 gap-1 rounded-lg border border-neutral-800 bg-neutral-950 p-2">
          {EMOJIS.map((e) => (
            <button key={e} onClick={() => { setTexto((t) => t + e); setEmojiAberto(false); }} className="rounded p-1 text-lg hover:bg-neutral-800">{e}</button>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2">
        <div className="flex gap-1">
          <button onClick={() => setEmojiAberto((v) => !v)} title="Emoji" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-neutral-800 hover:text-white"><Smile size={18} /></button>
          {permitirImagens && (
            <button onClick={() => imagemInputRef.current?.click()} title="Anexar imagem" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-neutral-800 hover:text-white"><ImageIcon size={18} /></button>
          )}
          {permitirArquivos && (
            <button onClick={() => arquivoInputRef.current?.click()} title="Anexar arquivo" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-neutral-800 hover:text-white"><Paperclip size={18} /></button>
          )}
          {permitirAudios && (
            <button
              onClick={gravando ? pararGravacao : iniciarGravacao}
              title={gravando ? "Parar gravação" : "Gravar áudio"}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${gravando ? "bg-red-500/20 text-red-400" : "text-neutral-400 hover:bg-neutral-800 hover:text-white"}`}
            >
              {gravando ? <Square size={16} /> : <Mic size={18} />}
            </button>
          )}
        </div>

        <textarea
          value={texto}
          onChange={(e) => onChangeTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          rows={1}
          placeholder="Digite sua mensagem..."
          className="max-h-32 flex-1 resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
        />

        <button onClick={enviar} disabled={!texto.trim()} title="Enviar mensagem" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0055FF] text-white transition hover:bg-[#1A6BFF] disabled:opacity-40">
          <Send size={16} />
        </button>
      </div>

      <input ref={imagemInputRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleArquivo(f, "IMAGE"); e.target.value = ""; }} />
      <input ref={arquivoInputRef} type="file" accept=".pdf,.docx,.xlsx,.pptx,.txt" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleArquivo(f, "FILE"); e.target.value = ""; }} />
    </div>
  );
};

export default Composer;
