import { Test, TestingModule } from '@nestjs/testing';
import { AccountDeletionPassengerController } from './account-deletion-passenger.controller';
import { LgpdService } from './lgpd.service';

const mockLgpdService = {
  listDeletionReasons: jest.fn(),
  createDeletionRequestSelf: jest.fn(),
};

const mockReq = { ip: '127.0.0.1' } as any;

describe('AccountDeletionPassengerController', () => {
  let controller: AccountDeletionPassengerController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AccountDeletionPassengerController],
      providers: [{ provide: LgpdService, useValue: mockLgpdService }],
    }).compile();

    controller = module.get<AccountDeletionPassengerController>(AccountDeletionPassengerController);
    jest.clearAllMocks();
  });

  describe('reasons', () => {
    it('delega ao LgpdService.listDeletionReasons e envelopa a resposta', async () => {
      mockLgpdService.listDeletionReasons.mockResolvedValue([{ id: 'reason-1', nome: 'Outro motivo' }]);

      const result = await controller.reasons('user-1');

      expect(mockLgpdService.listDeletionReasons).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ success: true, data: [{ id: 'reason-1', nome: 'Outro motivo' }] });
    });
  });

  describe('create', () => {
    it('delega ao LgpdService.createDeletionRequestSelf e devolve o protocolo na mensagem', async () => {
      mockLgpdService.createDeletionRequestSelf.mockResolvedValue({ id: 'req-1', protocolo: 'EXC-2026-00001' });

      const result = await controller.create({ reasonId: 'reason-1' }, 'user-1', mockReq);

      expect(mockLgpdService.createDeletionRequestSelf).toHaveBeenCalledWith('user-1', { reasonId: 'reason-1' }, '127.0.0.1');
      expect(result).toEqual({
        success: true,
        message: 'Solicitação registrada — protocolo EXC-2026-00001',
        data: { id: 'req-1', protocolo: 'EXC-2026-00001' },
      });
    });
  });
});
