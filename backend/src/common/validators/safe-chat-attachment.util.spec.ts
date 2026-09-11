import * as clamavClient from '../utils/clamav-client.util';
import { validateChatAttachment, CHAT_BLOCKED_EXTENSIONS } from './safe-chat-attachment.util';

// Auditoria Central de Comunicação (2026-09) — achado CRÍTICO: nem o REST nem
// o WebSocket validavam CONTEÚDO de anexo de chat antes desta função existir.
// Cobertura mais ampla que safe-file-base64.validator.ts de propósito: o
// Composer aceita imagem (jpg/png/webp), documento (pdf/docx/xlsx/pptx/txt) e
// áudio gravado (webm) — não só pdf/jpg/png dos DTOs administrativos.

const JPEG_B64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('resto do jpeg')]).toString('base64');
const PNG_B64 = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from('resto do png')]).toString('base64');
const WEBP_B64 = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP'), Buffer.from('resto')]).toString('base64');
const PDF_B64 = Buffer.from('%PDF-1.4 conteúdo qualquer').toString('base64');
const DOCX_B64 = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('conteúdo zip de um docx real')]).toString('base64');
const WEBM_B64 = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from('resto do webm')]).toString('base64');
const EXE_B64 = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.from('MZ header')]).toString('base64');
const TXT_B64 = Buffer.from('conteúdo de texto simples, sem byte nulo').toString('base64');
const MAX = 10 * 1024 * 1024;

describe('validateChatAttachment (achado CRÍTICO — chat sem validação de anexo)', () => {
  let scanBufferSpy: jest.SpiedFunction<typeof clamavClient.scanBuffer>;

  beforeEach(() => {
    scanBufferSpy = jest.spyOn(clamavClient, 'scanBuffer').mockResolvedValue({ status: 'clean' });
  });
  afterEach(() => scanBufferSpy.mockRestore());

  it('aceita imagem JPEG/PNG/WEBP reais', async () => {
    expect((await validateChatAttachment(JPEG_B64, 'foto.jpg', MAX)).valid).toBe(true);
    expect((await validateChatAttachment(PNG_B64, 'foto.png', MAX)).valid).toBe(true);
    expect((await validateChatAttachment(WEBP_B64, 'foto.webp', MAX)).valid).toBe(true);
  });

  it('aceita PDF real', async () => {
    expect((await validateChatAttachment(PDF_B64, 'contrato.pdf', MAX)).valid).toBe(true);
  });

  it('aceita docx/xlsx/pptx (ZIP + extensão correspondente) mas nunca um .zip puro', async () => {
    expect((await validateChatAttachment(DOCX_B64, 'planilha.docx', MAX)).valid).toBe(true);
    const zipCru = await validateChatAttachment(DOCX_B64, 'arquivo.zip', MAX);
    expect(zipCru.valid).toBe(false); // .zip está em CHAT_BLOCKED_EXTENSIONS de qualquer forma
  });

  it('aceita áudio gravado (.webm, EBML/Matroska)', async () => {
    expect((await validateChatAttachment(WEBM_B64, 'audio-123.webm', MAX)).valid).toBe(true);
  });

  it('aceita .txt cujo conteúdo é texto de verdade (sem byte nulo, UTF-8 válido)', async () => {
    expect((await validateChatAttachment(TXT_B64, 'notas.txt', MAX)).valid).toBe(true);
  });

  it('rejeita .txt cujo conteúdo tem byte nulo (provavelmente binário disfarçado)', async () => {
    const binarioComoTxt = Buffer.from([0x00, 0x01, 0x02, 0x03]).toString('base64');
    const out = await validateChatAttachment(binarioComoTxt, 'malicioso.txt', MAX);
    expect(out.valid).toBe(false);
  });

  it('rejeita um executável mesmo com extensão de imagem declarada (spoofing)', async () => {
    const out = await validateChatAttachment(EXE_B64, 'foto.jpg', MAX);
    expect(out.valid).toBe(false);
    expect(out.reason).toMatch(/não reconhecido/i);
  });

  it.each(CHAT_BLOCKED_EXTENSIONS)('bloqueia extensão %s antes mesmo de checar o conteúdo', async (ext) => {
    const out = await validateChatAttachment(PDF_B64, `arquivo${ext}`, MAX);
    expect(out.valid).toBe(false);
    expect(out.reason).toMatch(/extensão/i);
    expect(scanBufferSpy).not.toHaveBeenCalled();
  });

  it('rejeita base64 malformado', async () => {
    const out = await validateChatAttachment('###nao-e-base64-valido###', 'a.pdf', MAX);
    expect(out.valid).toBe(false);
  });

  it('rejeita buffer vazio', async () => {
    const out = await validateChatAttachment('', 'a.pdf', MAX);
    expect(out.valid).toBe(false);
    expect(out.reason).toMatch(/vazio/i);
  });

  it('rejeita quando excede o limite de MB configurado pelo tenant (dinâmico, não fixo)', async () => {
    const out = await validateChatAttachment(PDF_B64, 'a.pdf', 10); // 10 bytes — qualquer coisa estoura
    expect(out.valid).toBe(false);
    expect(out.reason).toMatch(/limite de upload/i);
  });

  it('aceita um data URI com prefixo (data:image/png;base64,...)', async () => {
    const out = await validateChatAttachment(`data:image/png;base64,${PNG_B64}`, 'foto.png', MAX);
    expect(out.valid).toBe(true);
  });

  it('rejeita quando o antivírus sinaliza infecção', async () => {
    scanBufferSpy.mockResolvedValue({ status: 'infected', signature: 'Eicar-Signature' });
    const out = await validateChatAttachment(PDF_B64, 'a.pdf', MAX);
    expect(out.valid).toBe(false);
    expect(out.reason).toMatch(/malicioso/i);
  });

  it('antivírus indisponível em produção: fail-closed (rejeita)', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    delete process.env.CLAMAV_FAIL_OPEN;
    try {
      scanBufferSpy.mockResolvedValue({ status: 'unavailable' });
      const out = await validateChatAttachment(PDF_B64, 'a.pdf', MAX);
      expect(out.valid).toBe(false);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it('antivírus indisponível fora de produção: fail-open (aceita — conveniência de dev)', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      scanBufferSpy.mockResolvedValue({ status: 'unavailable' });
      const out = await validateChatAttachment(PDF_B64, 'a.pdf', MAX);
      expect(out.valid).toBe(true);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
