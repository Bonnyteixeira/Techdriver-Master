import { Test, TestingModule } from '@nestjs/testing';
import { HelpContentController } from './help-content.controller';
import { HelpContentService } from './help-content.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  findAll: jest.fn(),
  findOne: jest.fn(),
  findVersions: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  setStatus: jest.fn(),
};

describe('HelpContentController', () => {
  let controller: HelpContentController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HelpContentController],
      providers: [{ provide: HelpContentService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<HelpContentController>(HelpContentController);
    jest.clearAllMocks();
  });

  it('findAll converte from/to em Date e empacota os filtros', async () => {
    mockSvc.findAll.mockResolvedValue([{ id: 'hc1' }]);

    const result = await controller.findAll('financeiro', 'dashboard', 'campoX', 'ATIVO', '2026-01-01', '2026-01-31');

    expect(mockSvc.findAll).toHaveBeenCalledWith({
      modulo: 'financeiro',
      subpagina: 'dashboard',
      campo: 'campoX',
      status: 'ATIVO',
      from: new Date('2026-01-01'),
      to: new Date('2026-01-31'),
    });
    expect(result).toEqual({ success: true, data: [{ id: 'hc1' }] });
  });

  it('findOne retorna o conteúdo encontrado', async () => {
    mockSvc.findOne.mockResolvedValue({ id: 'hc1' });
    await expect(controller.findOne('hc1')).resolves.toEqual({ success: true, data: { id: 'hc1' } });
  });

  it('versions retorna o histórico de versões', async () => {
    mockSvc.findVersions.mockResolvedValue([{ versao: 1 }, { versao: 2 }]);
    await expect(controller.versions('hc1')).resolves.toEqual({ success: true, data: [{ versao: 1 }, { versao: 2 }] });
  });

  it('create cria o conteúdo repassando o userId', async () => {
    const dto = { modulo: 'financeiro', texto: 'Ajuda' } as any;
    mockSvc.create.mockResolvedValue({ id: 'hc1', ...dto });
    const result = await controller.create(dto, 'u1');
    expect(mockSvc.create).toHaveBeenCalledWith(dto, 'u1');
    expect(result).toEqual({ success: true, message: 'Conteúdo de ajuda criado com sucesso', data: { id: 'hc1', ...dto } });
  });

  it('update atualiza o conteúdo e versiona', async () => {
    const dto = { texto: 'Novo texto' } as any;
    mockSvc.update.mockResolvedValue({ id: 'hc1', ...dto });
    const result = await controller.update('hc1', dto, 'u1');
    expect(mockSvc.update).toHaveBeenCalledWith('hc1', dto, 'u1');
    expect(result).toEqual({ success: true, message: 'Conteúdo de ajuda atualizado', data: { id: 'hc1', ...dto } });
  });

  it('activate chama setStatus com ATIVO', async () => {
    mockSvc.setStatus.mockResolvedValue({ id: 'hc1', status: 'ATIVO' });
    const result = await controller.activate('hc1', 'u1');
    expect(mockSvc.setStatus).toHaveBeenCalledWith('hc1', 'ATIVO', 'u1');
    expect(result).toEqual({ success: true, message: 'Conteúdo reativado', data: { id: 'hc1', status: 'ATIVO' } });
  });

  it('deactivate chama setStatus com INATIVO', async () => {
    mockSvc.setStatus.mockResolvedValue({ id: 'hc1', status: 'INATIVO' });
    const result = await controller.deactivate('hc1', 'u1');
    expect(mockSvc.setStatus).toHaveBeenCalledWith('hc1', 'INATIVO', 'u1');
    expect(result).toEqual({ success: true, message: 'Conteúdo desativado', data: { id: 'hc1', status: 'INATIVO' } });
  });
});
