import { Test, TestingModule } from '@nestjs/testing';
import { JuridicoDocumentosController } from './juridico-documentos.controller';
import { JuridicoDocumentosService } from './juridico-documentos.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { TipoJuridicoDocumento } from './entities/juridico-documento.entity';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  findAll: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
};

describe('JuridicoDocumentosController', () => {
  let controller: JuridicoDocumentosController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [JuridicoDocumentosController],
      providers: [{ provide: JuridicoDocumentosService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<JuridicoDocumentosController>(JuridicoDocumentosController);
    jest.clearAllMocks();
  });

  const master = { role: 'MASTER_ADMIN' as any, sub: 'admin1' };
  const franquiaA = { role: 'TENANT_ADMIN' as any, sub: 'u-a', tenantId: 'tenant-a' };

  const T1 = '11111111-1111-4111-8111-111111111111';
  const T_OUTRO = '22222222-2222-4222-8222-222222222222';

  it('findAll repassa tenantId e tipo (Matriz escolhe o tenant)', async () => {
    mockSvc.findAll.mockResolvedValue([]);
    await controller.findAll(master, T1, TipoJuridicoDocumento.TERMO);
    expect(mockSvc.findAll).toHaveBeenCalledWith(T1, TipoJuridicoDocumento.TERMO);
  });

  it('findAll trava a franquia no próprio tenant mesmo se ela pedir outro', async () => {
    mockSvc.findAll.mockResolvedValue([]);
    await controller.findAll(franquiaA, T_OUTRO, TipoJuridicoDocumento.LICENCA);
    expect(mockSvc.findAll).toHaveBeenCalledWith('tenant-a', TipoJuridicoDocumento.LICENCA);
  });

  it('findOne retorna o registro', async () => {
    mockSvc.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-a' });
    await expect(controller.findOne('d1', master)).resolves.toEqual({ success: true, data: { id: 'd1', tenantId: 'tenant-a' } });
  });

  it('findOne bloqueia franquia acessando registro de outro tenant (IDOR)', async () => {
    mockSvc.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-outro' });
    await expect(controller.findOne('d1', franquiaA)).rejects.toThrow('Acesso negado a recurso de outra operação (tenant)');
  });

  it('create repassa dto e userId', async () => {
    const dto = { tenantId: 't1', tipo: TipoJuridicoDocumento.LICENCA, titulo: 'Alvará' } as any;
    mockSvc.create.mockResolvedValue({ id: 'd1', ...dto });
    await controller.create(dto, 'user-1');
    expect(mockSvc.create).toHaveBeenCalledWith(dto, 'user-1');
  });

  it('update repassa id, dto e userId', async () => {
    mockSvc.update.mockResolvedValue({ id: 'd1', titulo: 'Novo' });
    await controller.update('d1', { titulo: 'Novo' } as any, 'user-1');
    expect(mockSvc.update).toHaveBeenCalledWith('d1', { titulo: 'Novo' }, 'user-1');
  });

  it('remove repassa id e userId', async () => {
    await controller.remove('d1', 'user-1');
    expect(mockSvc.remove).toHaveBeenCalledWith('d1', 'user-1');
  });
});
