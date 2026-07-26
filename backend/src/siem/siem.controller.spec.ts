import { Test, TestingModule } from '@nestjs/testing';
import { SiemController } from './siem.controller';
import { SiemService } from './siem.service';
import { SiemAction, SiemSeverity } from './entities/siem-event.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockSiemService = {
  findAll: jest.fn(),
  getStats: jest.fn(),
  emit: jest.fn(),
  formatCefString: jest.fn(),
};

describe('SiemController', () => {
  let controller: SiemController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SiemController],
      providers: [{ provide: SiemService, useValue: mockSiemService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<SiemController>(SiemController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('repassa filtros e paginação numérica (default limit=50)', async () => {
      mockSiemService.findAll.mockResolvedValue({ data: [{ id: 'e1' }], total: 1 });

      const result = await controller.findAll('t1', SiemAction.LOGIN_FAILED, SiemSeverity.HIGH, 2 as any, 100 as any);

      expect(mockSiemService.findAll).toHaveBeenCalledWith('t1', SiemAction.LOGIN_FAILED, SiemSeverity.HIGH, 2, 100);
      expect(result).toEqual({ success: true, data: [{ id: 'e1' }], total: 1 });
    });
  });

  describe('getStats', () => {
    it('retorna estatísticas de segurança envelopadas', async () => {
      mockSiemService.getStats.mockResolvedValue({ totalEventos: 100 });
      const result = await controller.getStats('t1');
      expect(mockSiemService.getStats).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { totalEventos: 100 } });
    });
  });

  describe('exportCef', () => {
    it('usa o tenantId do usuário atual quando o dto não informa um', async () => {
      const dto = { action: SiemAction.LOGIN_FAILED, severity: SiemSeverity.HIGH } as any;
      mockSiemService.emit.mockResolvedValue({ id: 'e1', tenantId: 't1' });
      mockSiemService.formatCefString.mockReturnValue('CEF:0|...');

      const result = await controller.exportCef(dto, 't1');

      expect(mockSiemService.emit).toHaveBeenCalledWith({ ...dto, tenantId: 't1' });
      expect(mockSiemService.formatCefString).toHaveBeenCalledWith({ id: 'e1', tenantId: 't1' });
      expect(result).toEqual({ success: true, data: { cef: 'CEF:0|...', event: { id: 'e1', tenantId: 't1' } } });
    });

    it('preserva o tenantId explícito do dto sobre o do usuário atual', async () => {
      const dto = { action: SiemAction.LOGIN_FAILED, severity: SiemSeverity.HIGH, tenantId: 't-explicito' } as any;
      mockSiemService.emit.mockResolvedValue({ id: 'e1', tenantId: 't-explicito' });
      mockSiemService.formatCefString.mockReturnValue('CEF:0|...');

      await controller.exportCef(dto, 't1');

      expect(mockSiemService.emit).toHaveBeenCalledWith({ ...dto, tenantId: 't-explicito' });
    });
  });
});
