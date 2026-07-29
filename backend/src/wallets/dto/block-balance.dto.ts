import { IsUUID, IsNumber, IsPositive, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BlockBalanceDto {
  @ApiProperty() @IsUUID() walletId: string;
  @ApiProperty() @IsNumber() @IsPositive() amount: number;
  @ApiProperty() @IsString() @MinLength(3) motivo: string;
}
