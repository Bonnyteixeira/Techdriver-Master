import { IsISO8601, IsNotEmpty, IsNumber, IsUUID, IsLatitude, IsLongitude } from 'class-validator';
import { ApiProperty, PickType } from '@nestjs/swagger';
import { CreateCorridaDto } from './create-corrida.dto';

// RN-078 — agendamento pelo passageiro (app). Mesmo corpo da solicitação
// imediata (pontos, paradas, categoria, serviços, cupom, pagamento) + o
// horário e a cotação obrigatória emitida para esse horário
// (POST /corridas/estimar com `agendadoPara`). Nada de identidade/tenant no
// corpo: passageiro e tenant vêm do JWT. O preço é o travado na cotação.
export class AgendarCorridaPassageiroDto extends PickType(CreateCorridaDto, [
  'origemEndereco', 'destinoEndereco', 'pagamentoMetodo', 'categoriaId',
  'serviceOptionIds', 'paradas', 'observacaoPassageiro', 'cupomCodigo',
] as const) {
  @ApiProperty() @IsNumber() @IsLatitude() origemLat: number;
  @ApiProperty() @IsNumber() @IsLongitude() origemLng: number;
  @ApiProperty() @IsNumber() @IsLatitude() destinoLat: number;
  @ApiProperty() @IsNumber() @IsLongitude() destinoLng: number;

  @ApiProperty({ description: 'Horário agendado (ISO 8601 com fuso) — o mesmo usado na estimativa' })
  @IsISO8601({ strict: true })
  agendadoPara: string;

  @ApiProperty({ description: 'Cotação emitida por POST /corridas/estimar com o mesmo agendadoPara' })
  @IsNotEmpty() @IsUUID()
  quoteId: string;
}
