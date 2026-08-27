import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompanyProfile } from './entities/company-profile.entity';
import { CompanySocialLink } from './entities/company-social-link.entity';
import { AppVersion } from './entities/app-version.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { JuridicoDocumento } from '../juridico-documentos/entities/juridico-documento.entity';
import { CompanyService } from './company.service';
import { CompanyController } from './company.controller';
import { CompanyDriverController } from './company-driver.controller';
import { CompanyPassengerController } from './company-passenger.controller';

// `JuridicoDocumento` entra aqui só como forFeature (leitura dos termos
// vigentes) — sem injetar JuridicoDocumentosService, exatamente como o módulo
// de Contabilidade faz com HrEmployee: leitura simples de outra tabela não
// justifica acoplar os dois serviços.
@Module({
  imports: [TypeOrmModule.forFeature([CompanyProfile, CompanySocialLink, AppVersion, Motorista, Passageiro, Tenant, JuridicoDocumento])],
  controllers: [CompanyController, CompanyDriverController, CompanyPassengerController],
  providers: [CompanyService],
  exports: [CompanyService],
})
export class CompanyModule {}
