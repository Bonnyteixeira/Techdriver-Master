import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Veiculo } from './entities/veiculo.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { VeiculosService } from './veiculos.service';
import { VeiculosController } from './veiculos.controller';

@Module({
  // Motorista/ServiceCategory registrados aqui só pra leitura em getMeu()
  // (resolver o veículo do motorista logado e sua categoria) — mesmo padrão
  // de WithdrawalsModule (entidades de outros domínios via forFeature direto,
  // sem importar o módulo inteiro).
  imports: [TypeOrmModule.forFeature([Veiculo, Motorista, ServiceCategory])],
  controllers: [VeiculosController],
  providers: [VeiculosService],
  exports: [VeiculosService],
})
export class VeiculosModule {}
