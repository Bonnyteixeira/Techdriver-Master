import { validateSafeFileBase64 } from './safe-file-base64.validator';

// P7 (hardening): antes desta implementação, nenhum upload (documentos de
// motorista, contratos, documentos jurídicos) validava extensão/MIME/tamanho
// — doc/SECURITY.md §15 exigia isso explicitamente. Testado por conteúdo real
// (magic bytes), não só pela extensão declarada — um .exe renomeado pra .pdf
// deve ser barrado mesmo assim.

const PDF_B64 = Buffer.from('%PDF-1.4 conteúdo qualquer').toString('base64');
const JPEG_B64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('resto do jpeg')]).toString('base64');
const PNG_B64 = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from('resto do png')]).toString('base64');
const EXE_B64 = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.from('MZ header de um executável Windows')]).toString('base64');

describe('validateSafeFileBase64 (P7 — upload seguro)', () => {
  it('aceita um PDF real (magic bytes %PDF)', () => {
    expect(validateSafeFileBase64(PDF_B64, 'contrato.pdf').valid).toBe(true);
  });

  it('aceita um JPEG real (magic bytes FF D8 FF)', () => {
    expect(validateSafeFileBase64(JPEG_B64, 'cnh-frente.jpg').valid).toBe(true);
  });

  it('aceita um PNG real (magic bytes 89 50 4E 47)', () => {
    expect(validateSafeFileBase64(PNG_B64, 'foto.png').valid).toBe(true);
  });

  it('aceita um data URI com prefixo (data:application/pdf;base64,...)', () => {
    const result = validateSafeFileBase64(`data:application/pdf;base64,${PDF_B64}`, 'contrato.pdf');
    expect(result.valid).toBe(true);
  });

  it('rejeita um executável mesmo com extensão .pdf declarada (spoofing de extensão)', () => {
    const result = validateSafeFileBase64(EXE_B64, 'documento.pdf');
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/não reconhecido/i);
  });

  it('rejeita extensão explicitamente bloqueada (.exe) mesmo sem checar o conteúdo', () => {
    const result = validateSafeFileBase64(PDF_B64, 'virus.exe');
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/não permitida/i);
  });

  it('rejeita .bat, .apk, .js, .dll (doc/SECURITY.md §15 — tipos bloqueados)', () => {
    for (const ext of ['.bat', '.apk', '.js', '.dll']) {
      expect(validateSafeFileBase64(PDF_B64, `arquivo${ext}`).valid).toBe(false);
    }
  });

  it('rejeita arquivo maior que o limite de tamanho', () => {
    const grande = Buffer.concat([Buffer.from([0x25, 0x50, 0x44, 0x46]), Buffer.alloc(11 * 1024 * 1024)]).toString('base64');
    const result = validateSafeFileBase64(grande, 'grande.pdf');
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/tamanho máximo/i);
  });

  it('rejeita base64 vazio/corrompido', () => {
    expect(validateSafeFileBase64('', 'x.pdf').valid).toBe(false);
  });
});
