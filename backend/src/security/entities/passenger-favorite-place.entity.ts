import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
// lat/lng saíam como TEXTO (decimal do pg) e o app quebrava o mapa com NaN ao
// escolher um favorito (LatLngBounds: NaN > NaN) — achado no teste em aparelho.
import { decimalTransformer } from '../../common/utils/decimal.transformer';

export enum FavoritePlaceType {
  CASA = 'CASA',
  TRABALHO = 'TRABALHO',
  OUTRO = 'OUTRO',
}

// Só relevante quando tipo=OUTRO — CASA/TRABALHO já são a própria
// categoria, não escolhem uma destas. Preparado pra virar customizável por
// tenant no futuro (hoje é um enum fixo, ver Tela Favoritos, "Categorias").
export enum FavoritePlaceCategoria {
  FAMILIA = 'FAMILIA',
  LAZER = 'LAZER',
  COMPRAS = 'COMPRAS',
  SAUDE = 'SAUDE',
  OUTROS = 'OUTROS',
}

// Endereços favoritos do passageiro (tela de Solicitar Corrida — "Casa" /
// "Trabalho" / "Favoritos") — precisa vir do backend, nunca só local (a
// versão antiga de FavoritesScreen.tsx era 100% mock, dado se perdia ao
// trocar de aparelho). CASA/TRABALHO são no máximo um de cada (reforçado no
// service, não aqui); OUTRO pode ter vários.
@Entity('passenger_favorite_places')
export class PassengerFavoritePlace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passenger_id' })
  passengerId: string;

  @Column({ type: 'enum', enum: FavoritePlaceType })
  tipo: FavoritePlaceType;

  // Nome de exibição — obrigatório pra OUTRO ("Academia", "Casa da mãe"...),
  // sempre "Casa"/"Trabalho" pra CASA/TRABALHO (o service preenche default).
  @Column()
  label: string;

  @Column()
  address: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, transformer: decimalTransformer })
  lat: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, transformer: decimalTransformer })
  lng: number;

  @Column({ type: 'enum', enum: FavoritePlaceCategoria, nullable: true })
  categoria: FavoritePlaceCategoria | null;

  @Column({ type: 'text', nullable: true })
  observacoes: string | null;

  // "Utilizado N vezes" / "Última utilização" na Tela Favoritos —
  // incrementados por PassengerFavoritesService.registrarUso() sempre que o
  // favorito é escolhido como destino (Favoritos ou sugestões de Solicitar
  // Corrida), nunca só ao visualizar.
  @Column({ name: 'usage_count', default: 0 })
  usageCount: number;

  @Column({ name: 'last_used_at', nullable: true })
  lastUsedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
