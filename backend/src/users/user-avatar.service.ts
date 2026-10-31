import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { StorageService } from '../storage/storage.service';
import { StorageProviderName } from '../storage/storage-provider.interface';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { nomeArquivoSeguro, validarImagemDataUrl } from '../common/utils/imagem-segura.util';

// Foto de perfil é pequena por natureza (exibida a 40px) — 2 MB é o mesmo teto
// das imagens de marca e já sobra; o painel reduz a imagem antes de enviar.
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export interface AvatarResumo {
  avatarAtualizadoEm: Date | null;
}

// Foto de perfil do próprio usuário logado (card do cabeçalho do painel). Só
// self-service: o id vem sempre do JWT, nunca do corpo/rota — ninguém troca a
// foto de outro usuário por aqui.
@Injectable()
export class UserAvatarService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly storage: StorageService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private async carregar(userId: string): Promise<User> {
    const user = await this.usersRepository.createQueryBuilder('u')
      .addSelect(['u.avatarUrl', 'u.avatarStorageKey'])
      .where('u.id = :userId', { userId })
      .getOne();
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user;
  }

  async definir(userId: string, dataUrl: string, nome?: string): Promise<AvatarResumo> {
    const user = await this.carregar(userId);
    // Valida pelos bytes reais (não pelo mime declarado) e recusa SVG.
    const imagem = await validarImagemDataUrl(dataUrl, AVATAR_MAX_BYTES);
    const stored = await this.storage.upload({
      dataUrl: imagem.dataUrl, fileName: nomeArquivoSeguro(nome, 'avatar'), mimeType: imagem.mime, folder: `avatars/${userId}`,
    });
    const avatarAtualizadoEm = new Date();
    await this.usersRepository.update(userId, {
      avatarUrl: stored.url, avatarMime: imagem.mime, avatarProvider: stored.provider,
      avatarStorageKey: stored.key ?? null, avatarAtualizadoEm,
    });
    // A foto anterior só sai do storage depois que a nova já está gravada.
    if (user.avatarUrl) await this.apagarArquivo(user);

    void this.auditLogs.log({
      tenantId: user.tenantId ?? undefined, userId, action: 'USER_AVATAR_UPDATED', resource: 'users', resourceId: userId,
      metadata: { tamanho: imagem.buffer.length, mime: imagem.mime },
    });
    return { avatarAtualizadoEm };
  }

  async remover(userId: string): Promise<AvatarResumo> {
    const user = await this.carregar(userId);
    if (!user.avatarUrl) return { avatarAtualizadoEm: null };
    await this.usersRepository.update(userId, {
      avatarUrl: null, avatarMime: null, avatarProvider: null, avatarStorageKey: null, avatarAtualizadoEm: null,
    });
    await this.apagarArquivo(user);
    void this.auditLogs.log({
      tenantId: user.tenantId ?? undefined, userId, action: 'USER_AVATAR_REMOVED', resource: 'users', resourceId: userId,
    });
    return { avatarAtualizadoEm: null };
  }

  /** Bytes (provider local) ou redirecionamento (s3) — mesmo contrato de BrandingService.arquivo. */
  async arquivo(userId: string): Promise<{ mime: string; buffer?: Buffer; redirect?: string }> {
    const user = await this.carregar(userId);
    if (!user.avatarUrl || !user.avatarMime) throw new NotFoundException('Usuário sem foto de perfil');
    if (user.avatarProvider === 's3') return { mime: user.avatarMime, redirect: user.avatarUrl };
    const base64 = /^data:[^;,]+;base64,(.*)$/s.exec(user.avatarUrl)?.[1] ?? '';
    return { mime: user.avatarMime, buffer: Buffer.from(base64, 'base64') };
  }

  // Falha ao apagar o arquivo antigo não desfaz a troca — fica só um órfão no
  // storage, nunca uma foto quebrada no perfil.
  private async apagarArquivo(user: User): Promise<void> {
    await this.storage
      .delete(user.avatarProvider as StorageProviderName | null, user.avatarStorageKey ?? null)
      .catch(() => undefined);
  }
}
