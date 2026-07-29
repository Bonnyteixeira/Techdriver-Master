import { IsUUID, IsNumber, IsPositive } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ReleaseBalanceDto {
  @ApiProperty() @IsUUID() walletId: string;
  @ApiProperty() @IsNumber() @IsPositive() amount: number;
}
