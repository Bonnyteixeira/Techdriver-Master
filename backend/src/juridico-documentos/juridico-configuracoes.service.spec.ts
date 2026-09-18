import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JuridicoConfiguracoesService } from './juridico-configuracoes.service';
import { JuridicoConfiguracao } from './entities/juridico-configuracao.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// a tela Configurações era 100% localStorage, sem efeito nenhum em
// calcularStatusVencimento(). Este teste trava o comportamento real:
// persistência por tenant + a janela calculada corretamente.

const mockRepo = { findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn() };
const mockAuditLogs = { log: jest.fn() };

describe('JuridicoConfiguracoesService', () => {
  let service: JuridicoConfiguracoesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JuridicoConfiguracoesService,
        { provide: getRepositoryToken(JuridicoConfiguracao), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogs },
      ],
    }).compile();

    service = module.get(JuridicoConfiguracoesService);
    jest.resetAllMocks();
  });

  describe('get', () => {
    it('devolve os defaults quando o tenant nunca configurou nada (sem gravar no banco)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const cfg = await service.get('tenant-A');
      expect(cfg.alerta90Dias).toBe(true);
      expect(cfg.uploadTamanhoMaximoMb).toBe(10);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('devolve a configuração real já salva do tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cfg-1', tenantId: 'tenant-A', alerta90Dias: false, uploadTamanhoMaximoMb: 5 });
      const cfg = await service.get('tenant-A');
      expect(cfg.alerta90Dias).toBe(false);
      expect(cfg.uploadTamanhoMaximoMb).toBe(5);
    });
  });

  describe('update', () => {
    it('cria a linha na primeira configuração (upsert)', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'cfg-1', tenantId: 'tenant-A', alerta90Dias: false });
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockResolvedValue({ id: 'cfg-1' });

      await service.update('tenant-A', { alerta90Dias: false }, 'user-1');

      expect(mockRepo.save).toHaveBeenCalled();
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', action: 'JURIDICO_CONFIGURACOES_EDICAO' }));
    });

    it('atualiza a linha existente sem duplicar', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'cfg-1', tenantId: 'tenant-A' })
        .mockResolvedValueOnce({ id: 'cfg-1', tenantId: 'tenant-A', retencaoArquivosDias: 90 });

      await service.update('tenant-A', { retencaoArquivosDias: 90 }, 'user-1');

      expect(mockRepo.update).toHaveBeenCalledWith('cfg-1', { retencaoArquivosDias: 90 });
      expect(mockRepo.create).not.toHaveBeenCalled();
    });
  });

  describe('janelaVencimentoDias', () => {
    it('usa a mais ampla das janelas habilitadas', async () => {
      mockRepo.findOne.mockResolvedValue({ alerta90Dias: false, alerta60Dias: true, alerta30Dias: true, alerta15Dias: true, alerta7Dias: true });
      expect(await service.janelaVencimentoDias('tenant-A')).toBe(60);
    });

    it('devolve 0 quando nenhum alerta está habilitado', async () => {
      mockRepo.findOne.mockResolvedValue({ alerta90Dias: false, alerta60Dias: false, alerta30Dias: false, alerta15Dias: false, alerta7Dias: false });
      expect(await service.janelaVencimentoDias('tenant-A')).toBe(0);
    });
  });
});
