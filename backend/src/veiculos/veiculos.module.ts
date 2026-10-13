import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Veiculo } from './entities/veiculo.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { VeiculoFoto } from './entities/veiculo-foto.entity';
import { VeiculosService } from './veiculos.service';
import { VeiculosController } from './veiculos.controller';
import { VeiculoFotosService } from './veiculo-fotos.service';
import { VeiculoFotosController } from './veiculo-fotos.controller';
import { StorageModule } from '../storage/storage.module';

@Module({
  // Motorista/ServiceCategory: leitura em getMeu()/vincularMotorista().
  // Corrida: checagem de corrida ativa antes do softDelete (V-07).
  // Tenant: validação de tenant existe/ATIVO no create (V-01).
  // VeiculoFoto + StorageModule: galeria de fotos do veículo.
  // Só os repositórios via forFeature — nunca os módulos inteiros (evita
  // ciclo; mesmo padrão de WithdrawalsModule / TrackingModule).
  imports: [TypeOrmModule.forFeature([Veiculo, Motorista, ServiceCategory, Corrida, Tenant, VeiculoFoto]), StorageModule],
  controllers: [VeiculosController, VeiculoFotosController],
  providers: [VeiculosService, VeiculoFotosService],
  exports: [VeiculosService],
})
export class VeiculosModule {}
