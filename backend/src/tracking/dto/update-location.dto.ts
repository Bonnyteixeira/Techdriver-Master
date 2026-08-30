import { IsUUID, IsNumber, IsOptional, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateLocationDto {
  // M-08: driverId/tenantId são IGNORADOS para um DRIVER (resolvidos do JWT).
  // Mantidos opcionais só por compatibilidade com o app atual, que ainda os
  // envia — o servidor nunca confia neles como identidade.
  @ApiPropertyOptional() @IsOptional() @IsUUID() driverId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() tenantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() rideId?: string;
  @ApiProperty() @IsNumber() latitude: number;
  @ApiProperty() @IsNumber() longitude: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() speed?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() heading?: number;
  @ApiProperty() @IsDateString() recordedAt: string;
}
