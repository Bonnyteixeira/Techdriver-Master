import { scanBuffer } from '../utils/clamav-client.util';

// Auditoria Central de Comunicação (2026-09) — achado CRÍTICO: nem o REST
// (`SendMessageDto.fileUrl`) nem o WebSocket (`chat.send`) validavam o
// CONTEÚDO de um anexo de chat — nenhum magic-bytes, nenhum antivírus,
// nenhum bloqueio de extensão. Um socket autenticado conseguia mandar
// qualquer coisa (HTML, JS, um executável) como "FILE"/"IMAGE", guardado e
// baixável por qualquer outro membro da conversa.
//
// Deliberadamente uma função simples (não um decorator de class-validator
// como `safe-file-base64.validator.ts`) porque o limite de tamanho é
// DINÂMICO — vem da config por tenant (`limiteUploadMb`), não dá pra fixar
// num decorator estático. Chamada direto de MessagingService.sendMessage(),
// o único caminho que REST e WebSocket compartilham — nunca duplicado.
//
// Cobertura de tipo mais ampla que safe-file-base64.validator.ts de
// propósito: o Composer do chat aceita imagem (jpg/png/webp), documento
// (pdf/docx/xlsx/pptx/txt) e áudio gravado (webm) — não só pdf/jpg/png como
// os DTOs administrativos (documento de motorista, contrato...). Arquivo
// PRÓPRIO em vez de alterar o validador compartilhado, pra não afrouxar os
// outros 11 chamadores dele pra tipos que eles nunca deveriam aceitar.

export const CHAT_BLOCKED_EXTENSIONS = ['.exe', '.bat', '.cmd', '.apk', '.js', '.dll', '.sh', '.msi', '.jar', '.zip', '.html', '.htm', '.svg'];

const OFFICE_EXTENSIONS = ['.docx', '.xlsx', '.pptx'];

interface Assinatura { bytes: number[]; offset?: number }

const IMAGE_SIGNATURES: Assinatura[] = [
  { bytes: [0xff, 0xd8, 0xff] }, // JPEG
  { bytes: [0x89, 0x50, 0x4e, 0x47] }, // PNG
];
const WEBP_RIFF: Assinatura = { bytes: [0x52, 0x49, 0x46, 0x46] }; // "RIFF"
const WEBP_MARK: Assinatura = { bytes: [0x57, 0x45, 0x42, 0x50], offset: 8 }; // "WEBP" @ byte 8
const PDF_SIGNATURE: Assinatura = { bytes: [0x25, 0x50, 0x44, 0x46] }; // %PDF
const ZIP_SIGNATURE: Assinatura = { bytes: [0x50, 0x4b, 0x03, 0x04] }; // docx/xlsx/pptx são ZIP por dentro
const WEBM_SIGNATURE: Assinatura = { bytes: [0x1a, 0x45, 0xdf, 0xa3] }; // EBML (WebM/Matroska)

function match(buffer: Buffer, sig: Assinatura): boolean {
  const offset = sig.offset ?? 0;
  return sig.bytes.every((byte, i) => buffer[offset + i] === byte);
}

function stripDataUriPrefix(value: string): string {
  const m = value.match(/^data:[^;]+;base64,(.*)$/s);
  return m ? m[1] : value;
}

function isProvavelmenteTexto(buffer: Buffer): boolean {
  // Heurística pro único tipo sem magic bytes confiável (.txt): sem byte nulo
  // (binário quase sempre tem) e decodifica como UTF-8 sem caractere de
  // substituição (0xFFFD), numa amostra dos primeiros 8KB.
  const amostra = buffer.subarray(0, 8192);
  if (amostra.includes(0)) return false;
  return !amostra.toString('utf-8').includes('�');
}

export interface ChatAttachmentValidation {
  valid: boolean;
  reason?: string;
  sizeBytes?: number;
}

export async function validateChatAttachment(
  base64: string,
  fileName: string | undefined,
  maxBytes: number,
): Promise<ChatAttachmentValidation> {
  const lower = (fileName ?? '').toLowerCase();
  if (CHAT_BLOCKED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return { valid: false, reason: `Extensão de arquivo não permitida: ${fileName}` };
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(stripDataUriPrefix(base64), 'base64');
  } catch {
    return { valid: false, reason: 'Conteúdo do anexo inválido' };
  }
  if (buffer.length === 0) return { valid: false, reason: 'Arquivo vazio' };
  if (buffer.length > maxBytes) {
    return { valid: false, reason: `Arquivo excede o limite de upload da operação (${(maxBytes / (1024 * 1024)).toFixed(0)}MB)`, sizeBytes: buffer.length };
  }

  const isWebp = match(buffer, WEBP_RIFF) && match(buffer, WEBP_MARK);
  const isImagem = IMAGE_SIGNATURES.some((s) => match(buffer, s)) || isWebp;
  const isPdf = match(buffer, PDF_SIGNATURE);
  const isOffice = match(buffer, ZIP_SIGNATURE) && OFFICE_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const isAudio = match(buffer, WEBM_SIGNATURE);
  const isTexto = lower.endsWith('.txt') && isProvavelmenteTexto(buffer);

  if (!isImagem && !isPdf && !isOffice && !isAudio && !isTexto) {
    return { valid: false, reason: 'Tipo de anexo não reconhecido — permitido: imagem (jpg/png/webp), PDF, docx/xlsx/pptx, txt ou áudio gravado (webm)', sizeBytes: buffer.length };
  }

  const scan = await scanBuffer(buffer);
  if (scan.status === 'infected') {
    return { valid: false, reason: `Anexo sinalizado como malicioso pelo antivírus (${scan.signature ?? 'assinatura desconhecida'}) — envio bloqueado.`, sizeBytes: buffer.length };
  }
  if (scan.status === 'unavailable') {
    const prod = process.env.NODE_ENV === 'production';
    const failOpen = process.env.CLAMAV_FAIL_OPEN === 'true';
    if (prod && !failOpen) {
      return { valid: false, reason: 'Não foi possível verificar o anexo com o antivírus no momento. Tente novamente em instantes.', sizeBytes: buffer.length };
    }
  }

  return { valid: true, sizeBytes: buffer.length };
}
