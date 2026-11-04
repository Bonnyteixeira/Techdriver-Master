import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PassengerCardTipo } from '../../security/entities/passenger-card-token.entity';

// P0-01 — confirmação do cartão cadastrado NO APARELHO pelo SDK do gateway
// (SetupIntent confirmado). Só o id da intenção trafega: número, validade e
// CVV nunca chegam ao backend (PCI). Com `forbidNonWhitelisted` global, um
// corpo com `number`/`ccv` é recusado com 400.
export class ConfirmarCartaoDto {
  @ApiProperty({ description: 'Id da intenção de cadastro no gateway (Stripe: seti_…)' })
  @IsNotEmpty() @IsString() @MaxLength(200)
  setupId: string;

  @ApiPropertyOptional({ enum: PassengerCardTipo, description: 'Usado só se o gateway não informar crédito/débito' })
  @IsOptional() @IsEnum(PassengerCardTipo)
  tipo?: PassengerCardTipo;
}
