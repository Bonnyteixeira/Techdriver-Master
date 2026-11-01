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

  @Column({ name: 'to_user_id' })
  toUserId: string;

  @Column({ type: 'enum', enum: RatingTarget })
  target: RatingTarget;

  @Column({ type: 'smallint' })
  score: number;

  @Column({ nullable: true })
  comment: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
