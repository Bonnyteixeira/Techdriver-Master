import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityOccurrence } from './entities/security-occurrence.entity';
import { SecurityIncident } from './entities/security-incident.entity';
import { SecurityRiskOverlay } from './entities/security-risk-overlay.entity';
import { SecurityFraud } from './entities/security-fraud.entity';
import { SecurityBlock } from './entities/security-block.entity';
import { SecurityPanicEvent } from './entities/security-panic-event.entity';
import { SecurityRiskArea } from './entities/security-risk-area.entity';
import { SecurityRule } from './entities/security-rule.entity';
import { DriverEmergencyContact } from './entities/driver-emergency-contact.entity';
import { PassengerEmergencyContact } from './entities/passenger-emergency-contact.entity';
import { SecurityTip } from './entities/security-tip.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { SecurityService } from './security.service';
import { SecurityController } from './security.controller';
import { SecurityDriverController } from './security-driver.controller';
import { SecurityPassengerController } from './security-passenger.controller';
import { EventsModule } from '../events/events.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SecurityOccurrence, SecurityIncident, SecurityRiskOverlay, SecurityFraud,
      SecurityBlock, SecurityPanicEvent, SecurityRiskArea, SecurityRule,
      DriverEmergencyContact, PassengerEmergencyContact, SecurityTip, Motorista, Passageiro, Corrida,
    ]),
    EventsModule,
    NotificationsModule,
  ],
  controllers: [SecurityController, SecurityDriverController, SecurityPassengerController],
  providers: [SecurityService],
  exports: [SecurityService],
})
export class SecurityModule {}
