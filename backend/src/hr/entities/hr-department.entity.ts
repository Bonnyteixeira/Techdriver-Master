import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// tenant_id NULL = departamento da própria Matriz (funcionários internos, ver
// HrEmployee) — mesma convenção de escopo independente já usada em
// DispatchSettings/Geofence: cada franquia (ou a Matriz) tem sua própria estrutura,
// sem herdar nem misturar. gestorResponsavelId aponta pra hr_employees.id sem FK
// (o gestor pode ainda não existir no momento da criação do departamento).
@Entity('hr_departments')
export class HrDepartment {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column({ type: 'text', nullable: true }) descricao: string | null;
  @Column({ name: 'gestor_responsavel_id', type: 'uuid', nullable: true }) gestorResponsavelId: string | null;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
