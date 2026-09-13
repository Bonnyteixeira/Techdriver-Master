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
export const IMAGEM_DATA_URI_REGEX = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/]+=*$/;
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

export function imagemBytesBatemComORotulo(dataUri: string): boolean {
  const match = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(dataUri);
  if (!match) return false;
  const checador = ASSINATURAS[match[1].toLowerCase()];
  if (!checador) return false;
  let buffer: Buffer;
  try {
    buffer = Buffer.from(match[2], 'base64');
  } catch {
    return false;
  }
  return checador(buffer);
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
