import { IsUUID, IsNumber, IsOptional, IsDateString, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateLocationDto {
  // M-08: driverId/tenantId são IGNORADOS para um DRIVER (resolvidos do JWT).
  // Mantidos opcionais só por compatibilidade com o app atual, que ainda os
  // envia — o servidor nunca confia neles como identidade.
  @ApiPropertyOptional() @IsOptional() @IsUUID() driverId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() tenantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() rideId?: string;
  // Certificação de produção (Gestão Operacional — 2ª passada, achado real —
  // mesma classe do CU-05 em Central Urbana): @IsNumber() sozinho já rejeita
  // NaN/Infinity por padrão, mas nunca limitava a FAIXA geográfica válida —
  // latitude=999 passava. Mesmos limites já usados nas 3 entidades de
  // urban-intelligence.
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) latitude: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) longitude: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) speed?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(360) heading?: number;
  @ApiProperty() @IsDateString() recordedAt: string;
}
