import { IsEnum, IsLatitude, IsLongitude, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FavoritePlaceType } from '../../security/entities/passenger-favorite-place.entity';

export class CreateFavoritePlaceDto {
  @ApiProperty({ enum: FavoritePlaceType }) @IsEnum(FavoritePlaceType) tipo: FavoritePlaceType;
  // Obrigatório só pra OUTRO — CASA/TRABALHO recebem o label padrão no
  // service se vier vazio (validado lá, não aqui, pra devolver mensagem
  // específica em vez de um 400 genérico).
  @ApiPropertyOptional() @IsOptional() @IsString() label?: string;
  @ApiProperty() @IsNotEmpty() @IsString() address: string;
  @ApiProperty() @IsLatitude() lat: number;
  @ApiProperty() @IsLongitude() lng: number;
}
