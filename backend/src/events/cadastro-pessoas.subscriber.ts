import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntitySubscriberInterface, InsertEvent, QueryRunner, TransactionCommitEvent, TransactionRollbackEvent } from 'typeorm';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { EventsGateway, TipoNovoCadastro } from './events.gateway';

type NovoCadastro = { tipo: TipoNovoCadastro; id: string; tenantId: string | null };
const CHAVE = '__novosCadastrosPessoas';

/**
 * Avisa o Painel (listagens de Motoristas/Passageiros) quando nasce um cadastro,
 * venha de onde vier: cadastro manual no painel, autocadastro pelo app
 * (driver-registration / passenger-registration), passageiro avulso da Central
 * de Atendimento — ou qualquer caminho futuro, sem precisar lembrar de emitir.
 *
 * Só emite DEPOIS do commit: os autocadastros rodam numa transação (User +
 * Motorista/Passageiro); avisar no afterInsert faria a lista recarregar antes
 * do registro existir. Inserts fora de transação emitem na hora.
 */
@Injectable()
export class CadastroPessoasSubscriber implements EntitySubscriberInterface {
  private readonly logger = new Logger(CadastroPessoasSubscriber.name);

  constructor(
    @InjectDataSource() dataSource: DataSource,
    private readonly eventsGateway: EventsGateway,
  ) {
    dataSource.subscribers.push(this);
  }

  afterInsert(event: InsertEvent<unknown>): void {
    const alvo = event.metadata.target;
    const tipo: TipoNovoCadastro | null =
      alvo === Motorista ? 'MOTORISTA' : alvo === Passageiro ? 'PASSAGEIRO' : alvo === Tenant ? 'OPERACAO' : null;
    if (!tipo) return;
    const entidade = event.entity as { id?: string; tenantId?: string | null };
    if (!entidade?.id) return;
    // Operação nova (franquia/própria/White Label) só interessa à Matriz: sem
    // tenantId o aviso vai apenas para a sala da Matriz, nunca para a franquia.
    const tenantId = tipo === 'OPERACAO' ? null : entidade.tenantId ?? null;
    const novo: NovoCadastro = { tipo, id: entidade.id, tenantId };

    const qr = event.queryRunner;
    if (qr?.isTransactionActive) {
      const pendentes = ((qr.data ??= {})[CHAVE] ??= []) as NovoCadastro[];
      pendentes.push(novo);
    } else {
      this.emitir([novo]);
    }
  }

  afterTransactionCommit(event: TransactionCommitEvent): void {
    this.emitir(this.retirar(event.queryRunner));
  }

  afterTransactionRollback(event: TransactionRollbackEvent): void {
    this.retirar(event.queryRunner); // cadastro desfeito — nada a avisar
  }

  private retirar(qr: QueryRunner | undefined): NovoCadastro[] {
    const pendentes = (qr?.data?.[CHAVE] ?? []) as NovoCadastro[];
    if (qr?.data) delete qr.data[CHAVE];
    return pendentes;
  }

  private emitir(novos: NovoCadastro[]): void {
    for (const n of novos) {
      try {
        this.eventsGateway.notificarNovoCadastro(n.tipo, n.id, n.tenantId);
      } catch (err) {
        // Aviso em tempo real é melhor-esforço: nunca pode derrubar o cadastro.
        this.logger.warn(`Falha ao avisar novo cadastro ${n.tipo} ${n.id}: ${(err as Error).message}`);
      }
    }
  }
}
