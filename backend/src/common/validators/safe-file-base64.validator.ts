import { registerDecorator, ValidationOptions, ValidationArguments } from 'class-validator';

// P7 (hardening) — doc/SECURITY.md §15 exige validação de extensão/MIME/
// tamanho em todo upload; a auditoria encontrou zero validação (documentos de
// motorista, contratos, documentos jurídicos chegam como base64 dentro do
// DTO, sem checagem nenhuma). A arquitetura real do projeto não usa
// multipart/form-data em lugar nenhum hoje (tudo é base64 embutido no JSON) —
// então a proteção equivalente e não-disruptiva é validar o CONTEÚDO
// decodificado aqui, no ponto em que o arquivo já é aceito, em vez de exigir
// uma migração de contrato de API (multipart) que quebraria todo frontend
// que já envia base64. Verifica magic bytes reais (não confia só na extensão/
// mimetype declarados pelo cliente — um `.pdf` que na verdade é um `.exe`
// renomeado é barrado) e tamanho máximo.

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

// Assinaturas reais (magic bytes) dos tipos permitidos por doc/SECURITY.md §15.
const SIGNATURES: { mime: string; bytes: number[] }[] = [
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] },
];

// Extensões explicitamente bloqueadas (doc/SECURITY.md §15) — checadas contra
// o nome de arquivo declarado, além da validação de conteúdo real acima.
const BLOCKED_EXTENSIONS = ['.exe', '.bat', '.cmd', '.apk', '.js', '.dll', '.sh', '.msi', '.jar'];

export interface SafeFileValidationResult {
  valid: boolean;
  reason?: string;
}

function stripDataUriPrefix(value: string): string {
  const match = value.match(/^data:[^;]+;base64,(.*)$/s);
  return match ? match[1] : value;
}

export function validateSafeFileBase64(base64: string, fileName?: string): SafeFileValidationResult {
  if (fileName) {
    const lower = fileName.toLowerCase();
    if (BLOCKED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      return { valid: false, reason: `Extensão de arquivo não permitida: ${fileName}` };
    }
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(stripDataUriPrefix(base64), 'base64');
  } catch {
    return { valid: false, reason: 'Conteúdo base64 inválido' };
  }

  if (buffer.length === 0) {
    return { valid: false, reason: 'Arquivo vazio' };
  }
  if (buffer.length > MAX_SIZE_BYTES) {
    return { valid: false, reason: `Arquivo excede o tamanho máximo permitido (${MAX_SIZE_BYTES / (1024 * 1024)}MB)` };
  }

  const reconhecido = SIGNATURES.some((sig) => sig.bytes.every((byte, i) => buffer[i] === byte));
  if (!reconhecido) {
    return { valid: false, reason: 'Tipo de arquivo não reconhecido — apenas PDF, JPG e PNG são permitidos' };
  }

  return { valid: true };
}

// Decorator de class-validator para uso direto em DTOs: @IsSafeFileBase64()
// no campo `arquivoBase64` (o nome do arquivo é lido do campo `arquivoNome`
// do mesmo objeto, mesma convenção já usada em todo o projeto).
export function IsSafeFileBase64(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isSafeFileBase64',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          if (value === undefined || value === null || value === '') return true; // campo opcional — IsOptional já cobre ausência
          if (typeof value !== 'string') return false;
          const obj = args.object as Record<string, unknown>;
          const fileName = typeof obj.arquivoNome === 'string' ? obj.arquivoNome : undefined;
          return validateSafeFileBase64(value, fileName).valid;
        },
        defaultMessage(args: ValidationArguments) {
          const obj = args.object as Record<string, unknown>;
          const value = args.value;
          const fileName = typeof obj.arquivoNome === 'string' ? obj.arquivoNome : undefined;
          if (typeof value !== 'string') return 'Arquivo inválido';
          return validateSafeFileBase64(value, fileName).reason ?? 'Arquivo inválido';
        },
      },
    });
  };
}
