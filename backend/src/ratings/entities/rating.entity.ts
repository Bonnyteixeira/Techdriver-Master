import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

export enum RatingTarget {
  DRIVER = 'DRIVER',
  PASSENGER = 'PASSENGER',
}

// P1-07: uma avaliação por (corrida, autor, alvo) — migration 1700000270000.
@Entity('ratings')
@Index('UQ_ratings_ride_from_target', ['rideId', 'fromUserId', 'target'], { unique: true })
export class Rating {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'ride_id' })
  rideId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'from_user_id' })
  fromUserId: string;

  // F7-05: NULL quando o avaliado é passageiro avulso, sem conta (migration 1700000271000).
  @Column({ name: 'to_user_id', type: 'uuid', nullable: true })
  toUserId: string | null;

  @Column({ type: 'enum', enum: RatingTarget })
  target: RatingTarget;

  @Column({ type: 'smallint' })
  score: number;

  @Column({ nullable: true })
  comment: string;

  // F7-03: códigos de RATING_TAGS[target] (migration 1700000272000).
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
