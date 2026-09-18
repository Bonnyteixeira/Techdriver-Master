import { Test, TestingModule } from '@nestjs/testing';
import { LanguagesController } from './languages.controller';
import { LanguagesService } from './languages.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  listActive: jest.fn(),
  listAll: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
};

describe('LanguagesController', () => {
  let controller: LanguagesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [LanguagesController],
      providers: [{ provide: LanguagesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<LanguagesController>(LanguagesController);
    jest.clearAllMocks();
  });

  it('listActive envelopa os idiomas ativos', async () => {
    mockSvc.listActive.mockResolvedValue([{ id: '1', ativo: true }]);
    await expect(controller.listActive()).resolves.toEqual({ success: true, data: [{ id: '1', ativo: true }] });
  });

  it('listAll envelopa todos os idiomas', async () => {
    mockSvc.listAll.mockResolvedValue([{ id: '1' }, { id: '2' }]);
    await expect(controller.listAll()).resolves.toEqual({ success: true, data: [{ id: '1' }, { id: '2' }] });
  });

  it('create repassa o dto e envelopa com mensagem de sucesso', async () => {
    const dto = { codigo: 'fr-FR', nome: 'Français', bandeira: '🇫🇷' } as any;
    mockSvc.create.mockResolvedValue({ id: '1', ...dto });
    const result = await controller.create(dto);
    expect(mockSvc.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ success: true, message: 'Idioma cadastrado', data: { id: '1', ...dto } });
  });

  it('update repassa id e dto', async () => {
    mockSvc.update.mockResolvedValue({ id: '1', ativo: false });
    const result = await controller.update('1', { ativo: false });
    expect(mockSvc.update).toHaveBeenCalledWith('1', { ativo: false });
    expect(result).toEqual({ success: true, message: 'Idioma atualizado', data: { id: '1', ativo: false } });
  });

  it('remove chama o service e confirma a remoção', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const result = await controller.remove('1');
    expect(mockSvc.remove).toHaveBeenCalledWith('1');
    expect(result).toEqual({ success: true, message: 'Idioma removido' });
  });
});
