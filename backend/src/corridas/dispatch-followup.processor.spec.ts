import { Test, TestingModule } from '@nestjs/testing';
import { DispatchFollowUpProcessor } from './dispatch-followup.processor';
import { CorridasService } from './corridas.service';

const mockCorridasService = { processarDispatchFollowUp: jest.fn() };

describe('DispatchFollowUpProcessor', () => {
  let processor: DispatchFollowUpProcessor;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [DispatchFollowUpProcessor, { provide: CorridasService, useValue: mockCorridasService }],
    }).compile();
    processor = module.get(DispatchFollowUpProcessor);
    jest.clearAllMocks();
  });

  it('processa o job "follow-up" delegando pro service', async () => {
    mockCorridasService.processarDispatchFollowUp.mockResolvedValue(undefined);
    await processor.process({ name: 'follow-up', data: { corridaId: 'c1' } } as any);
    expect(mockCorridasService.processarDispatchFollowUp).toHaveBeenCalledWith('c1');
  });

  it('ignora jobs de nome diferente (defesa contra reuso indevido da fila)', async () => {
    await processor.process({ name: 'outro-job', data: { corridaId: 'c1' } } as any);
    expect(mockCorridasService.processarDispatchFollowUp).not.toHaveBeenCalled();
  });

  it('não deixa uma exceção do service derrubar o worker (loga e segue)', async () => {
    mockCorridasService.processarDispatchFollowUp.mockRejectedValue(new Error('falha simulada'));
    await expect(processor.process({ name: 'follow-up', data: { corridaId: 'c1' } } as any)).resolves.toBeUndefined();
  });
});
