import { IsOptional, IsNumber, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

// Hardening P-03: esta rota administrativa (PATCH /corridas/:id) NÃO pode
// tocar dinheiro, status de pagamento, identidade (motorista/veículo) nem
// avaliações — antes o DTO aceitava tudo isso e a rota não tinha @Roles nem
// @CurrentUser, então um passageiro comum marcava qualquer corrida como PAGA,
// mudava o valor e reatribuía o motorista (confirmado ao vivo).
//
// Cada uma dessas operações tem (ou deve ter) o seu próprio fluxo guardado:
//  • pagamento → PaymentsService / webhooks do gateway
//  • motorista/veículo → aceitar()/dispatch
//  • avaliações → POST /ratings (passageiro) e PATCH /corridas/:id/avaliar (motorista)
//  • valor/km/duração no fechamento → finalizar()
//
// O que sobra aqui é só correção operacional de metadados de exibição por um
// papel administrativo, com escopo de tenant, aplicada via whitelist no service.
export class UpdateCorridaDto {
  @ApiPropertyOptional({ description: 'Correção da distância registrada (km) — apenas metadado de exibição' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  distanciaKm?: number;

  @ApiPropertyOptional({ description: 'Correção da duração registrada (min) — apenas metadado de exibição' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  duracaoMinutos?: number;
}
