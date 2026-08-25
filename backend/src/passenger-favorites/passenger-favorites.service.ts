import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PassengerFavoritePlace, FavoritePlaceType } from '../security/entities/passenger-favorite-place.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { CreateFavoritePlaceDto } from './dto/create-favorite-place.dto';
import { UpdateFavoritePlaceDto } from './dto/update-favorite-place.dto';

const DEFAULT_LABEL: Partial<Record<FavoritePlaceType, string>> = {
  [FavoritePlaceType.CASA]: 'Casa',
  [FavoritePlaceType.TRABALHO]: 'Trabalho',
};

// Endereços favoritos do passageiro — self-service, sempre resolvido pelo
// JWT (nunca por id vindo do cliente), mesmo padrão de
// PassengerPaymentMethodsService.
@Injectable()
export class PassengerFavoritesService {
  constructor(
    @InjectRepository(PassengerFavoritePlace)
    private readonly repo: Repository<PassengerFavoritePlace>,
    @InjectRepository(Passageiro)
    private readonly passageirosRepo: Repository<Passageiro>,
  ) {}

  private async resolvePassageiro(userId: string): Promise<Passageiro> {
    const passageiro = await this.passageirosRepo.findOne({ where: { userId } });
    if (!passageiro) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
    return passageiro;
  }

  async list(userId: string): Promise<PassengerFavoritePlace[]> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.repo.find({ where: { passengerId: passageiro.id }, order: { createdAt: 'ASC' } });
  }

  // CASA/TRABALHO são no máximo um de cada — criar de novo substitui o
  // anterior (upsert), em vez de acumular duplicatas que a UI teria que
  // decidir qual mostrar. OUTRO sempre cria um registro novo.
  async create(userId: string, dto: CreateFavoritePlaceDto): Promise<PassengerFavoritePlace> {
    const passageiro = await this.resolvePassageiro(userId);
    if (dto.tipo === FavoritePlaceType.OUTRO && !dto.label?.trim()) {
      throw new BadRequestException('Informe um nome pra este favorito');
    }
    if (dto.tipo !== FavoritePlaceType.OUTRO) {
      await this.repo.delete({ passengerId: passageiro.id, tipo: dto.tipo });
    }
    return this.repo.save(this.repo.create({
      tenantId: passageiro.tenantId,
      passengerId: passageiro.id,
      tipo: dto.tipo,
      label: dto.label?.trim() || DEFAULT_LABEL[dto.tipo] || 'Favorito',
      address: dto.address,
      lat: dto.lat,
      lng: dto.lng,
      categoria: dto.tipo === FavoritePlaceType.OUTRO ? (dto.categoria ?? null) : null,
      observacoes: dto.observacoes?.trim() || null,
    }));
  }

  private async findOwn(passengerId: string, id: string): Promise<PassengerFavoritePlace> {
    const place = await this.repo.findOne({ where: { id } });
    if (!place || place.passengerId !== passengerId) throw new NotFoundException('Favorito não encontrado');
    return place;
  }

  async update(userId: string, id: string, dto: UpdateFavoritePlaceDto): Promise<PassengerFavoritePlace> {
    const passageiro = await this.resolvePassageiro(userId);
    await this.findOwn(passageiro.id, id);
    await this.repo.update(id, {
      ...dto,
      label: dto.label?.trim() || undefined,
      observacoes: dto.observacoes !== undefined ? (dto.observacoes.trim() || null) : undefined,
    });
    return this.findOwn(passageiro.id, id);
  }

  // "Utilizado N vezes" / "Última utilização" — chamado sempre que o
  // favorito é escolhido como destino de uma solicitação (Favoritos ou
  // sugestões de Solicitar Corrida), nunca só ao visualizar.
  async registrarUso(userId: string, id: string): Promise<PassengerFavoritePlace> {
    const passageiro = await this.resolvePassageiro(userId);
    await this.findOwn(passageiro.id, id);
    await this.repo.increment({ id }, 'usageCount', 1);
    await this.repo.update(id, { lastUsedAt: new Date() });
    return this.findOwn(passageiro.id, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    const passageiro = await this.resolvePassageiro(userId);
    await this.findOwn(passageiro.id, id);
    await this.repo.delete(id);
  }
}
