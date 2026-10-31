import { BadRequestException } from '@nestjs/common';
import { scanBuffer } from './clamav-client.util';

export type MimeImagemSegura = 'image/jpeg' | 'image/png' | 'image/webp';

// Só imagem raster de verdade, conferida pelos bytes (nunca pela extensão ou
// pelo mime declarado). SVG fica de fora de propósito: é documento ativo
// (pode carregar script) e seria servido pela mesma origem do sistema.
const ASSINATURAS: { mime: MimeImagemSegura; teste: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', teste: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', teste: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: 'image/webp', teste: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
];

export interface ImagemValidada {
  buffer: Buffer;
  mime: MimeImagemSegura;
  /** Data URL regravada com o mime REAL (o declarado pelo navegador é ignorado). */
  dataUrl: string;
}

/**
 * Valida uma imagem recebida como data URL antes de guardá-la: tamanho, tipo
 * real pelos bytes (JPG/PNG/WEBP) e antivírus (fail-closed em produção, salvo
 * CLAMAV_FAIL_OPEN=true). Usada pela biblioteca do Site Institucional e pelas
 * imagens da Minha Marca (White Label).
 */
export async function validarImagemDataUrl(dataUrl: string, maxBytes: number): Promise<ImagemValidada> {
  const base64 = /^data:[^;,]+;base64,(.*)$/s.exec(dataUrl ?? '')?.[1];
  if (!base64) throw new BadRequestException('Envie a imagem como data URL (data:image/...;base64,...).');
  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length) throw new BadRequestException('Arquivo vazio.');
  if (buffer.length > maxBytes) {
    throw new BadRequestException(`Imagem maior que ${Math.round(maxBytes / (1024 * 1024))} MB — reduza antes de enviar.`);
  }

  const tipo = ASSINATURAS.find((a) => a.teste(buffer));
  if (!tipo) throw new BadRequestException('Formato não aceito — envie JPG, PNG ou WEBP.');

  const scan = await scanBuffer(buffer);
  if (scan.status === 'infected') throw new BadRequestException('Arquivo bloqueado pelo antivírus.');
  if (scan.status === 'unavailable' && process.env.NODE_ENV === 'production' && process.env.CLAMAV_FAIL_OPEN !== 'true') {
    throw new BadRequestException('Não foi possível verificar o arquivo com o antivírus agora. Tente novamente em instantes.');
  }

  return { buffer, mime: tipo.mime, dataUrl: `data:${tipo.mime};base64,${buffer.toString('base64')}` };
}

/** Nome de arquivo seguro para guardar/exibir (sem caminho, sem caracteres de controle). */
export const nomeArquivoSeguro = (nome: string | undefined, padrao = 'imagem') =>
  (nome ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 200) || padrao;
