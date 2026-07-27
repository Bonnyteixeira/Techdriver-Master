import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PaymentProvidersCatalogController } from './payment-providers-catalog.controller';
import { PaymentProvider } from './entities/payment-provider.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };
const mockRepo = { find: jest.fn() };

describe('PaymentProvidersCatalogController', () => {
  let controller: PaymentProvidersCatalogController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentProvidersCatalogController],
      providers: [{ provide: getRepositoryToken(PaymentProvider), useValue: mockRepo }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get(PaymentProvidersCatalogController);
    jest.clearAllMocks();
  });

  it('list() retorna o catálogo ordenado por nome', async () => {
    mockRepo.find.mockResolvedValue([{ code: 'ASAAS', nome: 'Asaas', implementado: true }]);
    const result = await controller.list();
    expect(mockRepo.find).toHaveBeenCalledWith({ order: { nome: 'ASC' } });
    expect(result).toEqual({ success: true, data: [{ code: 'ASAAS', nome: 'Asaas', implementado: true }] });
  });
});
