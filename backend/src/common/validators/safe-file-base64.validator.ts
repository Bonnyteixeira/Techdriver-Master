import { registerDecorator, ValidationOptions, ValidationArguments } from 'class-validator';
import { scanBuffer } from '../utils/clamav-client.util';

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

// Pendência P4 (certificação nacional — Upload Seguro): magic bytes barram um
// executável disfarçado de PDF, mas não um PDF/JPG/PNG genuíno com payload
// malicioso embutido (exploit de parser, macro, etc.) — só um scanner de
// conteúdo real (ClamAV) pega isso. Roda depois das checagens síncronas
// acima (mais baratas, falham rápido sem precisar de rede) — fail-open se o
// clamd estiver indisponível (`scanBuffer` já loga o aviso), mesmo raciocínio
// de resiliência usado em Sentry/alertas: a infraestrutura de segurança
// ficar fora do ar não pode travar um upload legítimo de usuário real.
// defaultMessage() do class-validator é síncrono e não recebe o resultado de
// validate() — precisa de um canal à parte pra levar a assinatura do malware
// encontrado até a mensagem de erro (útil pra quem for revisar o upload
// rejeitado). WeakMap por instância do DTO: validate() e defaultMessage() são
// sempre chamados na mesma instância, na mesma rodada de validação.
const ultimaDeteccao = new WeakMap<object, string>();

// TD-M11 (Remediação Go-Live): fail-CLOSED em produção. Antes, se o clamd
// estivesse fora do ar ou não configurado, o upload passava sem scan
// (fail-open) — um PDF/JPG/PNG com payload malicioso embutido entrava. Agora:
//  • infected  → sempre rejeita;
//  • unavailable + NODE_ENV=production → rejeita (a menos que
//    CLAMAV_FAIL_OPEN=true seja explicitamente setado — escape hatch para um
//    deploy que assume o risco conscientemente);
//  • unavailable fora de produção → passa (conveniência de dev local).
async function scanForMalware(base64: string): Promise<{ valid: boolean; reason?: string }> {
  const buffer = Buffer.from(stripDataUriPrefix(base64), 'base64');
  const result = await scanBuffer(buffer);
  if (result.status === 'infected') {
    return { valid: false, reason: `Arquivo sinalizado como malicioso pelo antivírus (${result.signature ?? 'assinatura desconhecida'}) — envio bloqueado.` };
  }
  if (result.status === 'unavailable') {
    const prod = process.env.NODE_ENV === 'production';
    const failOpen = process.env.CLAMAV_FAIL_OPEN === 'true';
    if (prod && !failOpen) {
      return { valid: false, reason: 'Não foi possível verificar o arquivo com o antivírus no momento. Tente novamente em instantes.' };
    }
  }
  return { valid: true };
}

export interface SafeFileBase64Options extends ValidationOptions {
  // Auditoria Central de Comunicação (2026-09) — achado MÉDIO: o validador
  // sempre lia `obj.arquivoNome`, hardcoded. Em `CreateComunicadoDto.anexoUrl`
  // o campo de verdade se chama `anexoNome` — o bloqueio de extensão nunca
  // rodava de fato ali (silenciosamente), só magic-bytes + antivírus (que
  // continuam funcionando, sem depender do nome do arquivo). Parametrizável
  // agora; default preserva o comportamento de todo chamador existente.
  fileNameField?: string;
}

// Decorator de class-validator para uso direto em DTOs: @IsSafeFileBase64()
// no campo `arquivoBase64` (o nome do arquivo é lido do campo indicado em
// `fileNameField`, `arquivoNome` por padrão — mesma convenção já usada no
// resto do projeto). Async — class-validator/NestJS ValidationPipe já dão
// suporte nativo a validadores assíncronos (aguardados automaticamente antes
// da resposta).
export function IsSafeFileBase64(validationOptions?: SafeFileBase64Options) {
  const fileNameField = validationOptions?.fileNameField ?? 'arquivoNome';
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isSafeFileBase64',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        async validate(value: unknown, args: ValidationArguments) {
          if (value === undefined || value === null || value === '') return true; // campo opcional — IsOptional já cobre ausência
          if (typeof value !== 'string') return false;
          const obj = args.object as Record<string, unknown>;
          const fileName = typeof obj[fileNameField] === 'string' ? (obj[fileNameField] as string) : undefined;
          const sync = validateSafeFileBase64(value, fileName);
          if (!sync.valid) return false;
          const scan = await scanForMalware(value);
          if (!scan.valid && scan.reason) ultimaDeteccao.set(args.object, scan.reason);
          return scan.valid;
        },
        defaultMessage(args: ValidationArguments) {
          const obj = args.object as Record<string, unknown>;
          const value = args.value;
          const fileName = typeof obj[fileNameField] === 'string' ? (obj[fileNameField] as string) : undefined;
          if (typeof value !== 'string') return 'Arquivo inválido';
          const sync = validateSafeFileBase64(value, fileName);
          if (!sync.valid) return sync.reason ?? 'Arquivo inválido';
          return ultimaDeteccao.get(args.object) ?? 'Arquivo sinalizado como malicioso pelo antivírus — envio bloqueado.';
        },
      },
    });
  };
}
