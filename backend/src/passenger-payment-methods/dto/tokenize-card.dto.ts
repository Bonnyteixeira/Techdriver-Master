import { IsEnum, IsNotEmpty, IsString, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PassengerCardTipo } from '../../security/entities/passenger-card-token.entity';

// Dados brutos do cartão — trafegam só nesta requisição autenticada (TLS),
// nunca são logados nem persistidos. PassengerPaymentMethodsService.tokenizeCard
// descarta este DTO assim que devolve o token do gateway.
export class TokenizeCardDto {
  @ApiProperty() @IsNotEmpty() @IsString() holderName: string;
  @ApiProperty() @IsNotEmpty() @IsString() @Matches(/^\d{13,19}$/, { message: 'Número do cartão inválido' }) number: string;
  @ApiProperty() @IsNotEmpty() @IsString() @Matches(/^(0[1-9]|1[0-2])$/, { message: 'Mês de validade inválido' }) expiryMonth: string;
  @ApiProperty() @IsNotEmpty() @IsString() @Matches(/^\d{4}$/, { message: 'Ano de validade inválido' }) expiryYear: string;
  @ApiProperty() @IsNotEmpty() @IsString() @Matches(/^\d{3,4}$/, { message: 'CVV inválido' }) ccv: string;
  @ApiProperty() @IsNotEmpty() @IsString() holderDocument: string;
  @ApiProperty({ enum: PassengerCardTipo }) @IsEnum(PassengerCardTipo) tipo: PassengerCardTipo;
}
