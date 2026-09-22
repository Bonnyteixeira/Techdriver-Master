import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import * as clamavClient from '../../common/utils/clamav-client.util';
import { CreateTicketDto } from './create-ticket.dto';
import { CreateComplaintDto, AddComplaintMessageDto } from './create-complaint.dto';
import { CreateLostItemDto } from './create-lost-item.dto';
import { AddTicketMessageDto } from './add-message.dto';

// AUDITORIA ENTERPRISE — Analytics/AI/Comunicação (achado real): `anexos`
// (CreateTicketDto/CreateComplaintDto/CreateLostItemDto) e `attachmentUrl`
// (AddTicketMessageDto/AddComplaintMessageDto) aceitavam QUALQUER string —
// nenhum magic-bytes, nenhum antivírus, nenhum limite de tamanho — antes
// desta correção. Endpoints self-service (DRIVER/PASSENGER abrindo
// reclamação/objeto perdido) e de Central de Suporte (qualquer papel com
// acesso ao módulo) aceitavam um anexo malicioso (HTML/executável/SVG com
// script) que ficava disponível pra quem mais participasse do ticket — mesma
// classe de bug já fechada em comunicados/notification-campaigns, nunca
// espelhada aqui. Este spec fixa a validação (mesmo motor —
// safe-file-base64.validator.ts — já usado em 11+ outros DTOs do projeto).

const PDF_B64 = Buffer.from('%PDF-1.4 conteúdo qualquer').toString('base64');
const JPEG_B64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('resto do jpeg')]).toString('base64');
const EXE_DISFARCADO_DE_ANEXO = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.from('MZ header de executável Windows')]).toString('base64');

describe('Anexos de Central de Suporte — validação real de conteúdo (achado real)', () => {
  let scanBufferSpy: jest.SpiedFunction<typeof clamavClient.scanBuffer>;

  beforeEach(() => {
    scanBufferSpy = jest.spyOn(clamavClient, 'scanBuffer').mockResolvedValue({ status: 'clean' });
  });

  afterEach(() => {
    scanBufferSpy.mockRestore();
  });

  describe('CreateTicketDto.anexos', () => {
    it('aceita PDF/JPEG reais (magic bytes válidos)', async () => {
      const dto = plainToInstance(CreateTicketDto, { subject: 'S', description: 'D', anexos: [PDF_B64, JPEG_B64] });
      expect(await validate(dto)).toHaveLength(0);
    });

    it('rejeita um executável disfarçado de anexo (spoofing de conteúdo)', async () => {
      const dto = plainToInstance(CreateTicketDto, { subject: 'S', description: 'D', anexos: [EXE_DISFARCADO_DE_ANEXO] });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('aceita ausência de anexos (campo opcional)', async () => {
      const dto = plainToInstance(CreateTicketDto, { subject: 'S', description: 'D' });
      expect(await validate(dto)).toHaveLength(0);
    });
  });

  const CATEGORIA_ID = '11111111-1111-4111-8111-111111111111';
  const CORRIDA_ID = '22222222-2222-4222-8222-222222222222';

  describe('CreateComplaintDto.anexos (self-service DRIVER/PASSENGER — Fazer uma Reclamação)', () => {
    it('rejeita anexo malicioso mesmo em endpoint self-service', async () => {
      const dto = plainToInstance(CreateComplaintDto, {
        categoriaId: CATEGORIA_ID,
        assunto: 'Problema',
        descricao: 'Descrição',
        anexos: [EXE_DISFARCADO_DE_ANEXO],
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'anexos')).toBe(true);
    });

    it('aceita anexo PDF/JPEG real', async () => {
      const dto = plainToInstance(CreateComplaintDto, {
        categoriaId: CATEGORIA_ID,
        assunto: 'Problema',
        descricao: 'Descrição',
        anexos: [PDF_B64],
      });
      expect(await validate(dto)).toHaveLength(0);
    });
  });

  describe('CreateLostItemDto.anexos (self-service PASSENGER — Objetos Perdidos)', () => {
    it('rejeita anexo malicioso', async () => {
      const dto = plainToInstance(CreateLostItemDto, {
        categoriaId: CATEGORIA_ID,
        corridaId: CORRIDA_ID,
        descricao: 'Esqueci minha mochila',
        anexos: [EXE_DISFARCADO_DE_ANEXO],
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'anexos')).toBe(true);
    });
  });

  describe('AddTicketMessageDto.attachmentUrl (mensagem de ticket — Central de Suporte)', () => {
    it('rejeita attachmentUrl malicioso', async () => {
      const dto = plainToInstance(AddTicketMessageDto, { content: 'Segue anexo', attachmentUrl: EXE_DISFARCADO_DE_ANEXO });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'attachmentUrl')).toBe(true);
    });

    it('aceita attachmentUrl PDF/JPEG real', async () => {
      const dto = plainToInstance(AddTicketMessageDto, { content: 'Segue anexo', attachmentUrl: JPEG_B64 });
      expect(await validate(dto)).toHaveLength(0);
    });
  });

  describe('AddComplaintMessageDto.attachmentUrl (complemento self-service de reclamação)', () => {
    it('rejeita attachmentUrl malicioso', async () => {
      const dto = plainToInstance(AddComplaintMessageDto, { content: 'Complemento', attachmentUrl: EXE_DISFARCADO_DE_ANEXO });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'attachmentUrl')).toBe(true);
    });
  });
});
