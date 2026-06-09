import { IsUUID, IsNumber, IsOptional, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateLocationDto {
  @ApiProperty() @IsUUID() driverId: string;
  @ApiProperty() @IsUUID() tenantId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() rideId?: string;
  @ApiProperty() @IsNumber() latitude: number;
  @ApiProperty() @IsNumber() longitude: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() speed?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() heading?: number;
  @ApiProperty() @IsDateString() recordedAt: string;
}
