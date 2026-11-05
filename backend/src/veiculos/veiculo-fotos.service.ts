import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import { nomeArquivoSeguro, validarImagemDataUrl } from '../common/utils/imagem-segura.util';
import { RequestingUser, VeiculosService } from './veiculos.service';
import { VeiculoFoto } from './entities/veiculo-foto.entity';
import { POSICOES_FOTO_VEICULO, PosicaoFotoVeiculo, tiposDaGaleria, validarPosicoesFoto } from './fotos-posicoes.config';

// Configuração inconsistente derruba a subida da API, não um envio em produção.
validarPosicoesFoto();

type TipoFotoVeiculo = string;

/** Fotos de veículo: até 3 MB (o painel reduz a imagem antes de enviar). */
export const VEICULO_FOTO_MAX_BYTES = 3 * 1024 * 1024;

export interface VeiculoFotoResumo {
  id: string;
  tipo: TipoFotoVeiculo;
  nome: string;
  mime: string;
  tamanho: number;
  atualizadaEm: Date;
}

const resumo = (f: VeiculoFoto): VeiculoFotoResumo => ({
  id: f.id, tipo: f.tipo, nome: f.nome, mime: f.mime, tamanho: f.tamanho, atualizadaEm: f.updatedAt ?? f.createdAt,
});

/**
 * Fotos adicionais do veículo (traseira, laterais, interna) — uma por posição,
 * posições decididas pela plataforma (fotos-posicoes.config.ts). Toda operação passa
 * primeiro por VeiculosService.findOne(id, requester): o mesmo isolamento de
 * tenant do cadastro (franquia só mexe nos próprios veículos; Matriz em todos).
 */
@Injectable()
export class VeiculoFotosService {
  constructor(
    @InjectRepository(VeiculoFoto)
    private readonly fotosRepo: Repository<VeiculoFoto>,
    private readonly veiculosService: VeiculosService,
    private readonly storage: StorageService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  /** Posições configuradas pela plataforma (a principal é a foto `fotoUrl` do veículo). */
  static posicoes(): readonly PosicaoFotoVeiculo[] {
    return POSICOES_FOTO_VEICULO;
  }

  /** Só posições da galeria configurada — a principal vai pelo PATCH /veiculos/:id (fotoUrl). */
  static tipoValido(tipo: string, posicoes: readonly PosicaoFotoVeiculo[] = POSICOES_FOTO_VEICULO): TipoFotoVeiculo {
    const galeria = tiposDaGaleria(posicoes);
    if (!galeria.includes(tipo)) {
      throw new BadRequestException(`Posição de foto inválida. Use: ${galeria.join(', ')}.`);
    }
    return tipo;
  }

  /** Fotos das posições configuradas, na ordem da configuração (posição removida da config não aparece). */
  async listar(veiculoId: string, requester: RequestingUser): Promise<VeiculoFotoResumo[]> {
    await this.veiculosService.findOne(veiculoId, requester);
    const galeria = tiposDaGaleria();
    const fotos = await this.fotosRepo.find({ where: { veiculoId } });
    return fotos
      .filter((f) => galeria.includes(f.tipo))
      .sort((a, b) => galeria.indexOf(a.tipo) - galeria.indexOf(b.tipo))
      .map(resumo);
  }

  /** Grava (ou substitui) a foto da posição. Valida tamanho, tipo real pelos bytes e antivírus. */
  async enviar(veiculoId: string, tipo: TipoFotoVeiculo, dataUrl: string, nome: string | undefined, requester: RequestingUser): Promise<VeiculoFotoResumo> {
    const veiculo = await this.veiculosService.findOne(veiculoId, requester);
    const imagem = await validarImagemDataUrl(dataUrl, VEICULO_FOTO_MAX_BYTES);
    const nomeLimpo = nomeArquivoSeguro(nome, `${tipo.toLowerCase()}.${imagem.mime.split('/')[1]}`);
    const stored = await this.storage.upload({ dataUrl: imagem.dataUrl, fileName: nomeLimpo, mimeType: imagem.mime, folder: `veiculos/${veiculo.tenantId}/${veiculoId}` });

    const anterior = await this.fotosRepo.createQueryBuilder('f').addSelect('f.url')
      .where('f.veiculo_id = :veiculoId AND f.tipo = :tipo', { veiculoId, tipo }).getOne();
    const dados = {
      nome: nomeLimpo, mime: imagem.mime, tamanho: imagem.buffer.length,
      url: stored.url, storageKey: stored.key, provider: stored.provider, enviadoPor: requester.sub ?? null,
    };

    let salva: VeiculoFoto;
    try {
      if (anterior) {
        await this.fotosRepo.update(anterior.id, dados);
        salva = (await this.fotosRepo.findOne({ where: { id: anterior.id } }))!;
      } else {
        salva = await this.fotosRepo.save(this.fotosRepo.create({ ...dados, tenantId: veiculo.tenantId, veiculoId, tipo }));
      }
    } catch (e) {
      // Falhou a gravação: o arquivo recém-enviado não pode ficar órfão no storage.
      await this.storage.delete(stored.provider, stored.key).catch(() => undefined);
      throw e;
    }
    // Substituiu: o arquivo antigo sai do storage (no provider local não há nada externo).
    if (anterior) await this.storage.delete(anterior.provider as 'local' | 's3', anterior.storageKey).catch(() => undefined);

    this.audit(anterior ? 'VEHICLE_PHOTO_REPLACED' : 'VEHICLE_PHOTO_UPLOADED', veiculo, requester, { tipo, fotoId: salva.id, tamanho: salva.tamanho });
    return resumo(salva);
  }

  async remover(veiculoId: string, tipo: TipoFotoVeiculo, requester: RequestingUser): Promise<void> {
    const veiculo = await this.veiculosService.findOne(veiculoId, requester);
    const foto = await this.fotosRepo.findOne({ where: { veiculoId, tipo } });
    if (!foto) return; // idempotente
    await this.fotosRepo.delete(foto.id);
    await this.storage.delete(foto.provider as 'local' | 's3', foto.storageKey).catch(() => undefined);
    this.audit('VEHICLE_PHOTO_REMOVED', veiculo, requester, { tipo, fotoId: foto.id });
  }

  /** Bytes da foto — só depois de conferir o acesso ao veículo dono dela. */
  async arquivo(veiculoId: string, fotoId: string, requester: RequestingUser): Promise<{ mime: string; buffer: Buffer }> {
    await this.veiculosService.findOne(veiculoId, requester);
    const foto = await this.fotosRepo.createQueryBuilder('f').addSelect('f.url')
      .where('f.id = :fotoId AND f.veiculo_id = :veiculoId', { fotoId, veiculoId }).getOne();
    if (!foto) throw new NotFoundException('Foto não encontrada.');
    if (foto.provider === 's3') {
      // Entregue pela própria API (autenticada) — sem expor a URL do bucket nem depender de CORS dele.
      const resp = await fetch(foto.url);
      if (!resp.ok) throw new NotFoundException('Arquivo da foto indisponível no armazenamento.');
      return { mime: foto.mime, buffer: Buffer.from(await resp.arrayBuffer()) };
    }
    const base64 = /^data:[^;,]+;base64,(.*)$/s.exec(foto.url)?.[1] ?? '';
    return { mime: foto.mime, buffer: Buffer.from(base64, 'base64') };
  }

  /* ── TELA-40 — fotos do veículo pelo app do motorista ─────────────────────
   * O veículo é sempre o vinculado ao motorista do JWT (nunca um id do
   * cliente) e o resto passa pelos mesmos métodos do painel — mesmo
   * isolamento de tenant, validação de imagem, antivírus e auditoria. O
   * motorista vê e envia/substitui as posições da galeria; remover foto e
   * trocar a principal (foto_url) continuam só com a administração. */

  async listarDoMotorista(userId: string, requester: RequestingUser): Promise<VeiculoFotoResumo[]> {
    return this.listar(await this.veiculosService.idDoVeiculoDoMotorista(userId), requester);
  }

  async enviarDoMotorista(userId: string, tipo: TipoFotoVeiculo, dataUrl: string, nome: string | undefined, requester: RequestingUser): Promise<VeiculoFotoResumo> {
    return this.enviar(await this.veiculosService.idDoVeiculoDoMotorista(userId), tipo, dataUrl, nome, requester);
  }

  /** Arquivo em base64 no JSON — mesmo formato dos documentos do motorista no app. */
  async arquivoDoMotorista(userId: string, fotoId: string, requester: RequestingUser): Promise<{ mime: string; arquivoBase64: string }> {
    const arquivo = await this.arquivo(await this.veiculosService.idDoVeiculoDoMotorista(userId), fotoId, requester);
    return { mime: arquivo.mime, arquivoBase64: arquivo.buffer.toString('base64') };
  }

  private audit(action: string, veiculo: { id: string; tenantId: string; placa: string }, requester: RequestingUser, metadata: Record<string, unknown>): void {
    void this.auditLogsService.log({
      tenantId: veiculo.tenantId,
      userId: requester.sub,
      action,
      resource: 'veiculos',
      resourceId: veiculo.id,
      metadata: { placa: veiculo.placa, actorRole: requester.role ?? null, ...metadata },
    });
  }
}
