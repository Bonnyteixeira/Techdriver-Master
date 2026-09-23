import { ValidatorConstraint, ValidatorConstraintInterface, ValidationOptions, registerDecorator } from 'class-validator';

// AUDITORIA ENTERPRISE — Central de Notificações (achado real, execução ao
// vivo): o campo `imagem` (data URI base64) só tinha `@IsString()` nos DTOs
// de campanha e modelo — nenhuma validação de mime nem de tamanho no
// backend. Provado explorável: uma campanha com um SVG contendo <script>
// era aceita (201) e servida de volta por GET /notification-campaigns/:id/imagem
// — rota PÚBLICA e sem autenticação — com Content-Type: image/svg+xml, exatamente
// o par (SVG interativo + sem auth) que torna esse formato perigoso: se essa
// URL for aberta diretamente no navegador (não só usada como <img src>, que
// não executa script embutido em SVG do mesmo jeito que uma navegação
// direta), o conteúdo malicioso roda no contexto de origem da API. O
// frontend já restringe upload a PNG/JPG/WEBP (ImageUploadArea,
// `accept="image/png,image/jpeg,image/webp"` + regex própria) — isso nunca
// foi espelhado no backend, que é quem realmente precisa impor o limite,
// já que a tela é só uma camada de conveniência, nunca de segurança.
//
// Tamanho: sem limite dedicado, um payload de ~20MB de "imagem" era aceito
// (só o limite genérico de 25MB do body parser barrava). 6.000.000
// caracteres de base64 ≈ 4,5MB de binário — folgado para uma imagem de
// notificação push, sem permitir abuso de armazenamento por campanha.
export const IMAGEM_MAX_LENGTH = 6_000_000;
export const IMAGEM_MENSAGEM_INVALIDA = 'Imagem inválida — apenas PNG, JPG ou WEBP em base64 (data URI), até ~4,5MB.';

// AUDITORIA ENTERPRISE GOLD (achado real, execução ao vivo) — o regex acima
// valida só o RÓTULO da data URI (`data:image/png;base64,...`), nunca os
// bytes de fato. Provado: um payload rotulado `image/png` mas contendo
// JavaScript puro (não um PNG de verdade) passava pelo regex e era aceito.
// A propriedade de segurança principal (Content-Type nunca é
// interpretável por navegador, já que só png/jpeg/webp saem daqui) se
// mantinha mesmo assim — nenhum dos três MIME permitidos é executável — mas
// o dado gravado é lixo se algum consumidor real (ex.: o app mobile,
// quando existir) tentar decodificar como imagem de verdade. Checagem de
// assinatura binária (magic bytes) fecha esse resíduo: valida que o
// conteúdo REALMENTE é do formato que ele afirma ser, não só o rótulo.
const ASSINATURAS: Record<string, (buf: Buffer) => boolean> = {
  png: (b) => b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
  jpeg: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  jpg: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  webp: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
};

// Formato aceito: data:image/(png|jpg|jpeg|webp);base64,<A-Z a-z 0-9 + /...> seguido de '=' opcionais.
// Antes isso era uma regex aplicada ao payload INTEIRO (até 6M caracteres):
// no Node 20 (runtime de produção e do CI) o motor de regex estourava a pilha
// de backtracking — "RangeError: Maximum call stack size exceeded" —, e como
// o class-validator roda todos os decorators mesmo com @MaxLength já falho,
// um upload grande virava HTTP 500 em vez de 400. Agora a regex só olha o
// prefixo curto e o corpo base64 é conferido num laço linear, sem backtracking.
const PREFIXO_DATA_URI = /^data:image[/](png|jpe?g|webp);base64,/;

function ehCaractereBase64(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 43 || c === 47; // A-Z a-z 0-9 + /
}

export function separarImagemDataUri(dataUri: string): { formato: string; base64: string } | null {
  if (typeof dataUri !== 'string') return null;
  const prefixo = PREFIXO_DATA_URI.exec(dataUri.slice(0, 32));
  if (!prefixo) return null;
  const corpo = dataUri.slice(prefixo[0].length);
  let i = 0;
  while (i < corpo.length && ehCaractereBase64(corpo.charCodeAt(i))) i++;
  if (i === 0) return null; // ao menos 1 caractere base64
  while (i < corpo.length && corpo.charCodeAt(i) === 61) i++; // '=' só no final
  if (i !== corpo.length) return null;
  return { formato: prefixo[1].toLowerCase(), base64: corpo };
}

export function imagemBytesBatemComORotulo(dataUri: string): boolean {
  const partes = separarImagemDataUri(dataUri);
  if (!partes) return false;
  const checador = ASSINATURAS[partes.formato];
  if (!checador) return false;
  let buffer: Buffer;
  try {
    buffer = Buffer.from(partes.base64, 'base64');
  } catch {
    return false;
  }
  return checador(buffer);
}

@ValidatorConstraint({ name: 'imagemDataUriValida', async: false })
class ImagemDataUriConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && separarImagemDataUri(value) !== null;
  }
  defaultMessage(): string {
    return IMAGEM_MENSAGEM_INVALIDA;
  }
}

/** Data URI de imagem PNG/JPG/WEBP em base64 — validação linear (substitui o antigo @Matches(regex) sobre o payload inteiro). */
export function IsImagemDataUri(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: ImagemDataUriConstraint,
    });
  };
}

@ValidatorConstraint({ name: 'imagemBytesBatemComORotulo', async: false })
class ImagemBytesConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (value === undefined || value === null || value === '') return true; // @IsOptional cobre isso; aqui só valida quando presente
    return typeof value === 'string' && imagemBytesBatemComORotulo(value);
  }
  defaultMessage(): string {
    return 'O conteúdo da imagem não corresponde ao formato declarado (PNG/JPG/WEBP) — arquivo corrompido ou adulterado.';
  }
}

/** Valida que os bytes decodificados da imagem batem com a assinatura binária do formato declarado no rótulo — fecha o gap de "polyglot" que o regex de formato sozinho não cobre. */
export function IsImagemComBytesValidos(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: ImagemBytesConstraint,
    });
  };
}
