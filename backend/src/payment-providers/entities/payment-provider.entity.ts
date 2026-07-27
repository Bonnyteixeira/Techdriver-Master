import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Catálogo de tipos de gateway que a plataforma sabe integrar — seedado pela
// migration, não é CRUD de admin (cadastrar um provedor novo exige escrever
// um adapter novo, então a lista é definida em código). `implementado=false`
// significa que só existe teste de conectividade (IntegrationsService.testGateway)
// mas nenhum adapter de cobrança real ainda — a franquia pode salvar a
// credencial e o roteamento pode apontar pra ele, mas o PaymentRouterService
// pula esses provedores na hora de processar cobrança de verdade.
@Entity('payment_providers')
export class PaymentProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  code: string;

  @Column()
  nome: string;

  @Column({ default: false })
  implementado: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
