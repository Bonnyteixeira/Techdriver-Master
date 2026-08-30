import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Veiculo } from './entities/veiculo.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { VeiculosService } from './veiculos.service';
import { VeiculosController } from './veiculos.controller';

@Module({
  // Motorista/ServiceCategory: leitura em getMeu()/vincularMotorista().
  // Corrida: checagem de corrida ativa antes do softDelete (V-07).
  // Tenant: validação de tenant existe/ATIVO no create (V-01).
  // Só os repositórios via forFeature — nunca os módulos inteiros (evita
  // ciclo; mesmo padrão de WithdrawalsModule / TrackingModule).
  imports: [TypeOrmModule.forFeature([Veiculo, Motorista, ServiceCategory, Corrida, Tenant])],
  controllers: [VeiculosController],
  providers: [VeiculosService],
  exports: [VeiculosService],
})
export class VeiculosModule {}
