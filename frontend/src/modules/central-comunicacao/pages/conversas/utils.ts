import { Conversation, Message } from "../../../../services/messaging.service";

export function nomeConversa(conv: Conversation, meuId: string | undefined): string {
  if (conv.type === "DIRECT") return conv.otherMember?.name ?? "Conversa";
  return conv.name ?? "Conversa";
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function isImagemDataUrl(url?: string): boolean {
  return !!url && url.startsWith("data:image/");
}

export function isAudioDataUrl(url?: string): boolean {
  return !!url && url.startsWith("data:audio/");
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Lê o tamanho aproximado de um data URL em base64 (3/4 da string codificada). */
export function tamanhoDataUrl(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] ?? "";
  return Math.round((base64.length * 3) / 4);
}

export function agrupaPorDia(mensagens: Message[]): { dia: string; mensagens: Message[] }[] {
  const grupos = new Map<string, Message[]>();
  mensagens.forEach((m) => {
    const dia = new Date(m.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
    if (!grupos.has(dia)) grupos.set(dia, []);
    grupos.get(dia)!.push(m);
  });
  return Array.from(grupos.entries()).map(([dia, mensagens]) => ({ dia, mensagens }));
}
