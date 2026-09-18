import { validate } from 'class-validator';
import { IsSafeFileBase64, validateSafeFileBase64 } from './safe-file-base64.validator';
import * as clamavClient from '../utils/clamav-client.util';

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

// Pendência P4 (certificação nacional): a checagem de magic bytes já existia,
// mas nenhum scanner de conteúdo real (ClamAV) — testa o decorator completo
// (não só a função sync), mockando scanBuffer pra cobrir os 3 desfechos
// possíveis do antivírus sem depender de um clamd real rodando no CI.
class DocumentoDto {
  @IsSafeFileBase64()
  arquivoBase64?: string;

  arquivoNome?: string;
}

// Auditoria Central de Comunicação (2026-09) — achado MÉDIO: o decorator
// sempre lia `arquivoNome`, hardcoded — em CreateComunicadoDto.anexoUrl o
// campo real é `anexoNome`, então o bloqueio de extensão nunca rodava de
// fato (silenciosamente). `fileNameField` parametriza isso; default
// preserva o comportamento de todo chamador existente (11 DTOs).
class DtoComNomeDeArquivoCustomizado {
  @IsSafeFileBase64({ fileNameField: 'anexoNome' })
  anexoUrl?: string;

  anexoNome?: string;
}

describe('IsSafeFileBase64 — fileNameField customizável (achado MÉDIO)', () => {
  it('lê o nome do arquivo do campo indicado em fileNameField, não do hardcoded "arquivoNome"', async () => {
    const dto = Object.assign(new DtoComNomeDeArquivoCustomizado(), { anexoUrl: PDF_B64, anexoNome: 'virus.exe' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].constraints?.isSafeFileBase64).toMatch(/não permitida/i);
  });

  it('sem fileNameField (default "arquivoNome"), um campo chamado diferente nunca é lido — só magic bytes/antivírus valem', async () => {
    const dto = Object.assign(new DocumentoDto(), { arquivoBase64: PDF_B64 }); // sem arquivoNome
    const errors = await validate(dto);
    expect(errors).toHaveLength(0); // extensão nunca é checada (undefined), mas o PDF em si é válido
  });
});

describe('IsSafeFileBase64 decorator — integração com antivírus (pendência P4)', () => {
  let scanBufferSpy: jest.SpiedFunction<typeof clamavClient.scanBuffer>;

  beforeEach(() => {
    scanBufferSpy = jest.spyOn(clamavClient, 'scanBuffer');
  });

  afterEach(() => {
    scanBufferSpy.mockRestore();
  });

  it('aceita o arquivo quando o antivírus reporta "clean"', async () => {
    scanBufferSpy.mockResolvedValue({ status: 'clean' });
    const dto = Object.assign(new DocumentoDto(), { arquivoBase64: PDF_B64, arquivoNome: 'contrato.pdf' });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
    expect(scanBufferSpy).toHaveBeenCalledTimes(1);
  });

  it('rejeita o arquivo quando o antivírus encontra malware (ex.: assinatura EICAR)', async () => {
    scanBufferSpy.mockResolvedValue({ status: 'infected', signature: 'Eicar-Signature' });
    const dto = Object.assign(new DocumentoDto(), { arquivoBase64: PDF_B64, arquivoNome: 'contrato.pdf' });

    const errors = await validate(dto);

    expect(errors).toHaveLength(1);
    expect(errors[0].constraints?.isSafeFileBase64).toMatch(/Eicar-Signature/);
  });

  // TD-M11 (Remediação Go-Live): fail-CLOSED em produção.
  it('fora de produção: aceita o arquivo quando o ClamAV está indisponível', async () => {
    scanBufferSpy.mockResolvedValue({ status: 'unavailable' });
    const dto = Object.assign(new DocumentoDto(), { arquivoBase64: PDF_B64, arquivoNome: 'contrato.pdf' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('em produção: REJEITA o arquivo quando o ClamAV está indisponível (fail-closed)', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    delete process.env.CLAMAV_FAIL_OPEN;
    try {
      scanBufferSpy.mockResolvedValue({ status: 'unavailable' });
      const dto = Object.assign(new DocumentoDto(), { arquivoBase64: PDF_B64, arquivoNome: 'contrato.pdf' });
      const errors = await validate(dto);
      expect(errors).toHaveLength(1);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it('em produção com CLAMAV_FAIL_OPEN=true: aceita mesmo com o antivírus fora (escape hatch)', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    process.env.CLAMAV_FAIL_OPEN = 'true';
    try {
      scanBufferSpy.mockResolvedValue({ status: 'unavailable' });
      const dto = Object.assign(new DocumentoDto(), { arquivoBase64: PDF_B64, arquivoNome: 'contrato.pdf' });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    } finally {
      process.env.NODE_ENV = prev;
      delete process.env.CLAMAV_FAIL_OPEN;
    }
  });

  it('nunca chama o antivírus se a checagem de magic bytes já falhou (falha rápido, sem round-trip de rede)', async () => {
    const dto = Object.assign(new DocumentoDto(), { arquivoBase64: PDF_B64, arquivoNome: 'virus.exe' });

    const errors = await validate(dto);

    expect(errors).toHaveLength(1);
    expect(scanBufferSpy).not.toHaveBeenCalled();
  });
});
