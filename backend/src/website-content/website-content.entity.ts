import { Entity, PrimaryGeneratedColumn, Column, UpdateDateColumn, CreateDateColumn } from 'typeorm';

@Entity('website_content')
export class WebsiteContent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  section: string;

  @Column({ type: 'jsonb' })
  content: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
