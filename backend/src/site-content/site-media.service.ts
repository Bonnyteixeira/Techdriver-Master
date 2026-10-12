import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SiteMedia } from './entities/site-media.entity';
import { SiteContent } from './entities/site-content.entity';
import { StorageService } from '../storage/storage.service';
import { scanBuffer } from '../common/utils/clamav-client.util';
import { secaoPorChave } from './site-content.secoes';

export const SITE_MEDIA_MAX_BYTES = 5 * 1024 * 1024;

// Só imagem raster de verdade, conferida pelos bytes (nunca pela extensão ou
// pelo mime declarado). SVG fica de fora de propósito: é documento ativo
// (pode carregar script) e seria servido pela mesma origem do site.
const ASSINATURAS: { mime: string; teste: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', teste: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', teste: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: 'image/webp', teste: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
];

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
    const base64 = /^data:[^;,]+;base64,(.*)$/s.exec(dataUrl)?.[1];
    if (!base64) throw new BadRequestException('Envie a imagem como data URL (data:image/...;base64,...).');
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length) throw new BadRequestException('Arquivo vazio.');
    if (buffer.length > SITE_MEDIA_MAX_BYTES) throw new BadRequestException('Imagem maior que 5 MB — reduza antes de enviar.');

    const tipo = ASSINATURAS.find((a) => a.teste(buffer));
    if (!tipo) throw new BadRequestException('Formato não aceito — envie JPG, PNG ou WEBP.');

    const scan = await scanBuffer(buffer);
    if (scan.status === 'infected') throw new BadRequestException('Arquivo bloqueado pelo antivírus.');
    if (scan.status === 'unavailable' && process.env.NODE_ENV === 'production' && process.env.CLAMAV_FAIL_OPEN !== 'true') {
      throw new BadRequestException('Não foi possível verificar o arquivo com o antivírus agora. Tente novamente em instantes.');
    }

    // Regrava a data URL com o mime REAL (o declarado pelo navegador é ignorado).
    const dataUrlSegura = `data:${tipo.mime};base64,${buffer.toString('base64')}`;
    const nomeLimpo = nome.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 200) || 'imagem';
    const stored = await this.storage.upload({ dataUrl: dataUrlSegura, fileName: nomeLimpo, mimeType: tipo.mime, folder: 'site-institucional' });
    const salvo = await this.repo.save(this.repo.create({
      nome: nomeLimpo, mime: tipo.mime, tamanho: buffer.length,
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
