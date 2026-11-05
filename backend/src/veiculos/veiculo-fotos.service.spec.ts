import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { VeiculoFotosService } from './veiculo-fotos.service';
import { VeiculosService } from './veiculos.service';
import { VeiculoFoto } from './entities/veiculo-foto.entity';
import { tiposDaGaleria, validarPosicoesFoto } from './fotos-posicoes.config';
import { StorageService } from '../storage/storage.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

jest.mock('../common/utils/clamav-client.util', () => ({ scanBuffer: jest.fn().mockResolvedValue({ status: 'clean' }) }));

// PNG 1×1 real (assinatura 89 50 4E 47) — o tipo é conferido pelos bytes.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const tenantA = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'ua' };
const veiculoA = { id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23' };

const qb = { addSelect: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn() };
const fotosRepo = {
  find: jest.fn(), findOne: jest.fn(), update: jest.fn(), delete: jest.fn(),
  save: jest.fn(async (v: any) => ({ id: 'f-nova', createdAt: new Date(), updatedAt: new Date(), ...v })),
  create: jest.fn((v: any) => v),
  createQueryBuilder: jest.fn(() => qb),
};
const veiculosService = { findOne: jest.fn(), idDoVeiculoDoMotorista: jest.fn() };
const storage = { upload: jest.fn(), delete: jest.fn() };
const audit = { log: jest.fn() };

describe('VeiculoFotosService — galeria do veículo', () => {
  let service: VeiculoFotosService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VeiculoFotosService,
        { provide: getRepositoryToken(VeiculoFoto), useValue: fotosRepo },
        { provide: VeiculosService, useValue: veiculosService },
        { provide: StorageService, useValue: storage },
        { provide: AuditLogsService, useValue: audit },
      ],
    }).compile();
    service = module.get(VeiculoFotosService);
    veiculosService.findOne.mockResolvedValue(veiculoA);
    storage.upload.mockResolvedValue({ url: PNG, key: null, provider: 'local' });
    storage.delete.mockResolvedValue(undefined);
    qb.getOne.mockResolvedValue(null);
  });

  it('posição fora da configuração da plataforma → 400; a principal não entra na galeria (vai pelo fotoUrl)', () => {
    expect(() => VeiculoFotosService.tipoValido('TETO')).toThrow(BadRequestException);
    expect(() => VeiculoFotosService.tipoValido('FRONTAL')).toThrow(BadRequestException);
    expect(VeiculoFotosService.tipoValido('INTERNA')).toBe('INTERNA');
  });

  it('a quantidade de posições vem da configuração: outra lista vale sem mudar código', () => {
    const outra = [{ tipo: 'FRENTE', rotulo: 'Frente', principal: true }, { tipo: 'MOTOR', rotulo: 'Motor' }, { tipo: 'PORTA_MALAS', rotulo: 'Porta-malas' }];
    expect(() => validarPosicoesFoto(outra)).not.toThrow();
    expect(VeiculoFotosService.tipoValido('PORTA_MALAS', outra)).toBe('PORTA_MALAS');
    expect(() => VeiculoFotosService.tipoValido('INTERNA', outra)).toThrow(BadRequestException);
    expect(tiposDaGaleria(outra)).toEqual(['MOTOR', 'PORTA_MALAS']);
  });

  it('configuração inconsistente é recusada (falha na subida, não num envio)', () => {
    expect(() => validarPosicoesFoto([{ tipo: 'A1', rotulo: 'x' }])).toThrow(/exatamente 1 posição principal/);
    expect(() => validarPosicoesFoto([{ tipo: 'A1', rotulo: 'x', principal: true }, { tipo: 'A1', rotulo: 'y' }])).toThrow(/repetido/);
    expect(() => validarPosicoesFoto([{ tipo: 'minusculo', rotulo: 'x', principal: true }])).toThrow(/inválido/);
    expect(() => validarPosicoesFoto()).not.toThrow(); // a configuração real
  });

  it('listar esconde posições removidas da configuração', async () => {
    fotosRepo.find.mockResolvedValue([
      { id: '9', tipo: 'POSICAO_ANTIGA', nome: 'z', mime: 'image/png', tamanho: 1, updatedAt: new Date() },
      { id: '1', tipo: 'TRASEIRA', nome: 'a', mime: 'image/png', tamanho: 1, updatedAt: new Date() },
    ]);
    const r = await service.listar('v1', tenantA);
    expect(r.map((f) => f.tipo)).toEqual(['TRASEIRA']);
  });

  it('isolamento de tenant: veículo de outra franquia → 403 antes de tocar no storage', async () => {
    veiculosService.findOne.mockRejectedValue(new ForbiddenException());
    await expect(service.enviar('v1', 'TRASEIRA', PNG, 'a.png', tenantA)).rejects.toThrow(ForbiddenException);
    expect(veiculosService.findOne).toHaveBeenCalledWith('v1', tenantA);
    expect(storage.upload).not.toHaveBeenCalled();
    await expect(service.listar('v1', tenantA)).rejects.toThrow(ForbiddenException);
    await expect(service.arquivo('v1', 'f1', tenantA)).rejects.toThrow(ForbiddenException);
  });

  it('recusa arquivo que não é imagem pelos bytes, mesmo declarado como PNG', async () => {
    const falso = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
    await expect(service.enviar('v1', 'TRASEIRA', falso, 'x.png', tenantA)).rejects.toThrow(BadRequestException);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('primeira foto da posição: grava com o tenant do VEÍCULO e audita', async () => {
    const r = await service.enviar('v1', 'LATERAL_DIREITA', PNG, 'lado.png', tenantA);
    expect(fotosRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', veiculoId: 'v1', tipo: 'LATERAL_DIREITA', mime: 'image/png' }));
    expect(r).toEqual(expect.objectContaining({ id: 'f-nova', tipo: 'LATERAL_DIREITA' }));
    expect(r).not.toHaveProperty('url');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'VEHICLE_PHOTO_UPLOADED' }));
  });

  it('substituir: atualiza a mesma linha e apaga o arquivo antigo do storage', async () => {
    qb.getOne.mockResolvedValue({ id: 'f-old', provider: 's3', storageKey: 'k-old', url: 'https://x/old' });
    fotosRepo.findOne.mockResolvedValue({ id: 'f-old', tipo: 'TRASEIRA', nome: 'n', mime: 'image/png', tamanho: 1, updatedAt: new Date() });
    await service.enviar('v1', 'TRASEIRA', PNG, 'nova.png', tenantA);
    expect(fotosRepo.update).toHaveBeenCalledWith('f-old', expect.objectContaining({ mime: 'image/png' }));
    expect(fotosRepo.save).not.toHaveBeenCalled();
    expect(storage.delete).toHaveBeenCalledWith('s3', 'k-old');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'VEHICLE_PHOTO_REPLACED' }));
  });

  it('falha ao gravar no banco: o arquivo recém-enviado não fica órfão', async () => {
    storage.upload.mockResolvedValue({ url: 'https://x/new', key: 'k-new', provider: 's3' });
    fotosRepo.save.mockRejectedValueOnce(new Error('db down'));
    await expect(service.enviar('v1', 'INTERNA', PNG, 'i.png', tenantA)).rejects.toThrow('db down');
    expect(storage.delete).toHaveBeenCalledWith('s3', 'k-new');
  });

  it('remover é idempotente e apaga o arquivo', async () => {
    fotosRepo.findOne.mockResolvedValueOnce(null);
    await service.remover('v1', 'INTERNA', tenantA);
    expect(fotosRepo.delete).not.toHaveBeenCalled();

    fotosRepo.findOne.mockResolvedValueOnce({ id: 'f1', provider: 'local', storageKey: null });
    await service.remover('v1', 'INTERNA', tenantA);
    expect(fotosRepo.delete).toHaveBeenCalledWith('f1');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'VEHICLE_PHOTO_REMOVED' }));
  });

  it('arquivo: a foto precisa pertencer ao veículo informado', async () => {
    qb.getOne.mockResolvedValue(null);
    await expect(service.arquivo('v1', 'foto-de-outro-veiculo', tenantA)).rejects.toThrow(NotFoundException);
    expect(qb.where).toHaveBeenCalledWith(expect.stringContaining('f.veiculo_id = :veiculoId'), { fotoId: 'foto-de-outro-veiculo', veiculoId: 'v1' });

    qb.getOne.mockResolvedValue({ id: 'f1', provider: 'local', mime: 'image/png', url: PNG });
    const r = await service.arquivo('v1', 'f1', tenantA);
    expect(r.mime).toBe('image/png');
    expect(r.buffer.subarray(0, 4).toString('hex')).toBe('89504e47');
  });

  it('listar devolve na ordem das posições do sistema, sem a URL interna', async () => {
    fotosRepo.find.mockResolvedValue([
      { id: '2', tipo: 'INTERNA', nome: 'b', mime: 'image/png', tamanho: 1, updatedAt: new Date() },
      { id: '1', tipo: 'TRASEIRA', nome: 'a', mime: 'image/png', tamanho: 1, updatedAt: new Date(), url: 'segredo' },
    ]);
    const r = await service.listar('v1', tenantA);
    expect(r.map((f) => f.tipo)).toEqual(['TRASEIRA', 'INTERNA']);
    expect(r[0]).not.toHaveProperty('url');
  });

  describe('TELA-40 — fotos pelo app do motorista', () => {
    const motorista = { role: Role.DRIVER, tenantId: 'tenant-A', sub: 'user-motorista' };

    beforeEach(() => veiculosService.idDoVeiculoDoMotorista.mockResolvedValue('v1'));

    it('lista as fotos do veículo vinculado ao motorista do JWT, com o mesmo isolamento do painel', async () => {
      fotosRepo.find.mockResolvedValue([{ id: '1', tipo: 'TRASEIRA', nome: 'a', mime: 'image/png', tamanho: 1, updatedAt: new Date() }]);
      const r = await service.listarDoMotorista('user-motorista', motorista);
      expect(veiculosService.idDoVeiculoDoMotorista).toHaveBeenCalledWith('user-motorista');
      expect(veiculosService.findOne).toHaveBeenCalledWith('v1', motorista);
      expect(r.map((f) => f.tipo)).toEqual(['TRASEIRA']);
    });

    it('envio valida a imagem pelos bytes e grava no veículo do motorista, com auditoria', async () => {
      await expect(service.enviarDoMotorista('user-motorista', 'TRASEIRA', 'data:image/png;base64,AAAA', 'x.png', motorista))
        .rejects.toThrow(BadRequestException);
      expect(storage.upload).not.toHaveBeenCalled();

      const r = await service.enviarDoMotorista('user-motorista', 'TRASEIRA', PNG, 'traseira.png', motorista);
      expect(fotosRepo.create).toHaveBeenCalledWith(expect.objectContaining({ veiculoId: 'v1', tenantId: 'tenant-A', tipo: 'TRASEIRA', enviadoPor: 'user-motorista' }));
      expect(r.tipo).toBe('TRASEIRA');
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'VEHICLE_PHOTO_UPLOADED', userId: 'user-motorista' }));
    });

    it('arquivo devolve base64 e só de foto do próprio veículo', async () => {
      qb.getOne.mockResolvedValue({ id: 'f1', provider: 'local', mime: 'image/png', url: PNG });
      const r = await service.arquivoDoMotorista('user-motorista', 'f1', motorista);
      expect(r.mime).toBe('image/png');
      expect(Buffer.from(r.arquivoBase64, 'base64').subarray(0, 4).toString('hex')).toBe('89504e47');
      expect(qb.where).toHaveBeenCalledWith(expect.any(String), { fotoId: 'f1', veiculoId: 'v1' });
    });

    it('motorista sem veículo vinculado → 404, nada é gravado', async () => {
      veiculosService.idDoVeiculoDoMotorista.mockRejectedValue(new NotFoundException());
      await expect(service.enviarDoMotorista('user-motorista', 'TRASEIRA', PNG, undefined, motorista)).rejects.toThrow(NotFoundException);
      expect(storage.upload).not.toHaveBeenCalled();
    });
  });
});
