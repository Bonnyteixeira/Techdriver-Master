import React, { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";

// Mesmo padrão visual de MotivoDialog (shared.tsx), com Assunto + Mensagem —
// usado tanto pra reprovar um documento específico (sugestões de motivo)
// quanto pro botão avulso "Enviar Mensagem" na tela de Análise de Cadastro.
// Canal de entrega é sempre "Mensagem Interna" (notificação in-app) por
// enquanto — o corpo (Notification.channel) já suporta PUSH/EMAIL/SMS mais
// pra frente sem mudar esta tela.

const SUGESTOES = ["Documento ilegível", "Documento vencido", "Documento incorreto", "Documento incompleto"];

export const MensagemDialog: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  assuntoInicial?: string;
  mostrarSugestoes?: boolean;
  onConfirm: (assunto: string, mensagem: string) => void | Promise<void>;
}> = ({ open, onOpenChange, title, description, confirmLabel = "Enviar Mensagem", assuntoInicial = "", mostrarSugestoes, onConfirm }) => {
  const [assunto, setAssunto] = useState(assuntoInicial);
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);

  const reset = () => { setAssunto(assuntoInicial); setMensagem(""); };

  const handleConfirm = async () => {
    if (!assunto.trim() || !mensagem.trim()) return;
    setEnviando(true);
    await onConfirm(assunto.trim(), mensagem.trim());
    setEnviando(false);
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Assunto</label>
            <input
              value={assunto}
              onChange={(e) => setAssunto(e.target.value)}
              placeholder="Ex.: CNH reprovada"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            />
          </div>

          {mostrarSugestoes && (
            <div className="flex flex-wrap gap-1.5">
              {SUGESTOES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setMensagem((prev) => (prev ? `${prev} ${s}.` : `${s}.`))}
                  className="rounded-full border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs text-neutral-300 hover:border-blue-500 hover:text-white transition"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Mensagem</label>
            <textarea
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              rows={4}
              placeholder="Olá João. Sua CNH foi reprovada porque a imagem está ilegível. Por favor envie novamente."
              className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500"
            />
          </div>
        </div>

        <DialogFooter>
          <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!assunto.trim() || !mensagem.trim() || enviando}
            className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
          >
            {enviando ? "Enviando..." : confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
