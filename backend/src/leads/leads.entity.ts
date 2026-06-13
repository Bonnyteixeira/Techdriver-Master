import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

export enum LeadType {
  CONTACT = 'CONTACT',
  FRANCHISE = 'FRANCHISE',
}

export enum LeadStatus {
  NEW = 'NEW',
  CONTACTED = 'CONTACTED',
  CONVERTED = 'CONVERTED',
  DISCARDED = 'DISCARDED',
}

@Entity('leads')
export class Lead {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: LeadType })
  type: LeadType;

  @Column({ type: 'enum', enum: LeadStatus, default: LeadStatus.NEW })
  status: LeadStatus;

  @Column()
  name: string;

  @Column()
  email: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true, length: 2 })
  state: string;

  @Column({ nullable: true })
  address: string;

  @Column({ nullable: true, length: 10 })
  number: string;

  @Column({ nullable: true })
  neighborhood: string;

  @Column({ nullable: true })
  interest: string;

  @Column({ nullable: true })
  capital: string;

  @Column({ nullable: true })
  experience: string;

  @Column({ type: 'text', nullable: true })
  about: string;

  @Column({ nullable: true, length: 9 })
  cep: string;

  @CreateDateColumn()
  createdAt: Date;
}
