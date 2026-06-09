import { IsUUID, IsNumber, IsString, IsOptional, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class WithdrawDto {
  @ApiProperty() @IsUUID() walletId: string;
  @ApiProperty() @IsNumber() @Min(10) amount: number;
  @ApiProperty() @IsString() pixKey: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
}
