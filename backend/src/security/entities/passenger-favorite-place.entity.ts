import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum FavoritePlaceType {
  CASA = 'CASA',
  TRABALHO = 'TRABALHO',
  OUTRO = 'OUTRO',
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

  @Column({ type: 'decimal', precision: 10, scale: 7 })
  lat: number;

  @Column({ type: 'decimal', precision: 10, scale: 7 })
  lng: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
