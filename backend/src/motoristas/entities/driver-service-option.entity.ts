import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Vínculo N:N motorista x Serviço Personalizado (Etapa 05 do wizard de
// autocadastro — app mobile). Não duplica o catálogo: aponta para
// CustomService (backend/src/custom-services), que já é a fonte real de
// verdade dos serviços criados pela franquia no Painel Master
// (frontend/src/modules/servicos-personalizados). `active` permite
// desativar um vínculo sem apagar o histórico (ex.: franquia desativou o
// serviço, ou motorista deixou de oferecer).
@Entity('driver_service_options')
export class DriverServiceOption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'driver_id' })
  driverId: string;

  @Column({ name: 'service_option_id' })
  serviceOptionId: string;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
