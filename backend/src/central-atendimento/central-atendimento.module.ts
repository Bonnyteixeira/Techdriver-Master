import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Atendimento } from './entities/atendimento.entity';
import { ClienteFrequente } from './entities/cliente-frequente.entity';
import { ConfiguracaoCentralAtendimento } from './entities/configuracao-central-atendimento.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { User } from '../users/entities/user.entity';

import { CentralAtendimentoService } from './central-atendimento.service';
import { CentralAtendimentoController } from './central-atendimento.controller';

import { CorridasModule } from '../corridas/corridas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';

// Módulo corporativo da Central de Atendimento (remediação 2026-09 — substitui
// os 5 serviços localStorage do protótipo frontend). AuditLogsModule e
// ObservabilityModule já são @Global(). CorridasModule fornece CorridasService
// (despacho oficial) + CorridasAgendadasService; PassageirosModule fornece
// PassageirosService.findOrCreateAvulso.
@Module({
  imports: [
    TypeOrmModule.forFeature([Atendimento, ClienteFrequente, ConfiguracaoCentralAtendimento, Corrida, ServiceCategory, User]),
    CorridasModule,
    PassageirosModule,
  ],
  controllers: [CentralAtendimentoController],
  providers: [CentralAtendimentoService],
  exports: [CentralAtendimentoService],
})
export class CentralAtendimentoModule {}
