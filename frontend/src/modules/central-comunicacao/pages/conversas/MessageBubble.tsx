import React, { useState } from "react";
import { CheckCheck, Check, Download, Edit2, Trash2, File as FileIcon, CornerUpLeft } from "lucide-react";
import { Message, Contact } from "../../../../services/messaging.service";
import { labelCargo } from "../../components/shared";
import { isImagemDataUrl, isAudioDataUrl, iniciais } from "./utils";

export interface MessageBubbleProps {
  mensagem: Message;
  souEu: boolean;
  contato?: Contact;
  tenantNome?: string | null;
  lida?: boolean;
  mensagemRespondida?: Message | null;
  onEditar?: (id: string, novoConteudo: string) => void;
  onExcluir?: (id: string) => void;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ mensagem, souEu, contato, tenantNome, lida, mensagemRespondida, onEditar, onExcluir }) => {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(mensagem.content);

  if (mensagem.type === "SYSTEM") {
    return <div className="my-2 text-center text-[11px] text-neutral-500">{mensagem.content}</div>;
  }

  const nome = contato?.name ?? mensagem.senderName ?? "Usuário";
  const hora = new Date(mensagem.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  const salvarEdicao = () => {
    if (texto.trim() && texto !== mensagem.content) onEditar?.(mensagem.id, texto.trim());
    setEditando(false);
  };

  return (
    <div className={`flex gap-2.5 py-1.5 ${souEu ? "flex-row-reverse" : ""}`}>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-[11px] font-semibold text-neutral-300">
        {iniciais(nome)}
      </div>
      <div className={`max-w-[70%] space-y-1 ${souEu ? "items-end text-right" : ""}`}>
        {!souEu && (
          <div className="flex flex-wrap items-baseline gap-1.5">
            <span className="text-xs font-semibold text-white">{nome}</span>
            <span className="text-[10px] text-neutral-500">{labelCargo(contato?.role)}</span>
            {tenantNome && <span className="text-[10px] text-[#3C82FF]">· {tenantNome}</span>}
          </div>
        )}

        {mensagemRespondida && (
          <div className="rounded-lg border-l-2 border-[#0055FF] bg-neutral-900 px-2.5 py-1.5 text-[11px] text-neutral-400">
            <span className="flex items-center gap-1 text-neutral-500"><CornerUpLeft size={10} /> Resposta a {mensagemRespondida.senderName ?? "mensagem"}</span>
            <p className="truncate">{mensagemRespondida.content}</p>
          </div>
        )}

        <div className={`inline-block rounded-xl px-3.5 py-2.5 text-sm ${souEu ? "bg-[#0055FF] text-white" : "bg-neutral-800 text-neutral-100"}`}>
          {editando ? (
            <div className="space-y-1.5">
              <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} className="w-64 resize-none rounded-lg bg-neutral-950/40 px-2 py-1.5 text-sm text-white outline-none" />
              <div className="flex justify-end gap-1.5">
                <button onClick={() => setEditando(false)} className="text-[11px] text-neutral-300 hover:text-white">Cancelar</button>
                <button onClick={salvarEdicao} className="text-[11px] font-semibold text-white hover:underline">Salvar</button>
              </div>
            </div>
          ) : mensagem.deletedAt ? (
            <p className="italic text-neutral-400">Mensagem apagada</p>
          ) : isImagemDataUrl(mensagem.fileUrl) ? (
            <div className="space-y-1">
              <img src={mensagem.fileUrl} alt={mensagem.fileName ?? "Imagem"} className="max-h-64 rounded-lg object-cover" />
              {mensagem.content && mensagem.content !== mensagem.fileName && <p>{mensagem.content}</p>}
            </div>
          ) : isAudioDataUrl(mensagem.fileUrl) ? (
            <audio controls src={mensagem.fileUrl} className="h-9 max-w-[240px]" />
          ) : mensagem.fileUrl ? (
            <a href={mensagem.fileUrl} download={mensagem.fileName ?? "arquivo"} className="flex items-center gap-2 underline-offset-2 hover:underline">
              <FileIcon size={16} /> {mensagem.fileName ?? "Arquivo"} <Download size={13} />
            </a>
          ) : (
            <p className="whitespace-pre-wrap break-words">{mensagem.content}</p>
          )}
        </div>

        <div className={`flex items-center gap-1.5 text-[10px] text-neutral-500 ${souEu ? "justify-end" : ""}`}>
          <span>{hora}</span>
          {mensagem.isEdited && <span>· editada</span>}
          {souEu && !mensagem.deletedAt && (lida ? <CheckCheck size={12} className="text-[#3C82FF]" /> : <Check size={12} />)}
          {souEu && !mensagem.deletedAt && !editando && (
            <span className="ml-1 flex gap-1">
              <button onClick={() => setEditando(true)} className="hover:text-white"><Edit2 size={11} /></button>
              <button onClick={() => onExcluir?.(mensagem.id)} className="hover:text-red-400"><Trash2 size={11} /></button>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
