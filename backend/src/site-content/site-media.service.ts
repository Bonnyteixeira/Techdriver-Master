import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SiteMedia } from './entities/site-media.entity';
import { SiteContent } from './entities/site-content.entity';
import { StorageService } from '../storage/storage.service';
import { nomeArquivoSeguro, validarImagemDataUrl } from '../common/utils/imagem-segura.util';
import { secaoPorChave } from './site-content.secoes';

export const SITE_MEDIA_MAX_BYTES = 5 * 1024 * 1024;

export const urlPublicaDaMidia = (id: string) => `/api/v1/public/site-media/${id}`;

@Injectable()
export class SiteMediaService {
  constructor(
    @InjectRepository(SiteMedia) private readonly repo: Repository<SiteMedia>,
    @InjectRepository(SiteContent) private readonly conteudoRepo: Repository<SiteContent>,
    private readonly storage: StorageService,
  ) {}

  async listar() {
    const itens = await this.repo.find({ order: { createdAt: 'DESC' } });
    return itens.map((m) => ({ ...m, url: urlPublicaDaMidia(m.id) }));
  }

  async enviar(dataUrl: string, nome: string, enviadoPor: string | undefined) {
    // Tamanho, tipo real pelos bytes e antivírus — validação compartilhada com a Minha Marca.
    const imagem = await validarImagemDataUrl(dataUrl, SITE_MEDIA_MAX_BYTES);
    const nomeLimpo = nomeArquivoSeguro(nome);
    const stored = await this.storage.upload({ dataUrl: imagem.dataUrl, fileName: nomeLimpo, mimeType: imagem.mime, folder: 'site-institucional' });
    const salvo = await this.repo.save(this.repo.create({
      nome: nomeLimpo, mime: imagem.mime, tamanho: imagem.buffer.length,
      url: stored.url, storageKey: stored.key, provider: stored.provider, enviadoPor: enviadoPor ?? null,
    }));
    const { url: _interna, ...meta } = salvo;
    return { ...meta, url: urlPublicaDaMidia(salvo.id) };
  }

  /** Seções (rascunho ou publicado) que usam a mídia — impede apagar imagem que está no site. */
  async emUso(id: string): Promise<string[]> {
    const linhas = await this.conteudoRepo
      .createQueryBuilder('c')
      .where('c.rascunho::text LIKE :alvo OR c.publicado::text LIKE :alvo', { alvo: `%${urlPublicaDaMidia(id)}%` })
      .getMany();
    return linhas.map((l) => secaoPorChave(l.chave)?.nome ?? l.chave);
  }

  async remover(id: string): Promise<void> {
    const midia = await this.repo.findOne({ where: { id } });
    if (!midia) throw new NotFoundException('Imagem não encontrada.');
    const uso = await this.emUso(id);
    if (uso.length) throw new ConflictException(`Imagem em uso em: ${uso.join(', ')}. Troque-a nessas seções antes de apagar.`);
    await this.repo.delete(id);
    await this.storage.delete(midia.provider, midia.storageKey);
  }

  /** Para servir a imagem publicamente: bytes (provider local) ou URL externa (s3). */
  async arquivo(id: string): Promise<{ mime: string; buffer?: Buffer; redirect?: string }> {
    const midia = await this.repo.createQueryBuilder('m').addSelect('m.url').where('m.id = :id', { id }).getOne();
    if (!midia) throw new NotFoundException('Imagem não encontrada.');
    if (midia.provider === 's3') return { mime: midia.mime, redirect: midia.url };
    const base64 = /^data:[^;,]+;base64,(.*)$/s.exec(midia.url)?.[1] ?? '';
    return { mime: midia.mime, buffer: Buffer.from(base64, 'base64') };
  }
}
