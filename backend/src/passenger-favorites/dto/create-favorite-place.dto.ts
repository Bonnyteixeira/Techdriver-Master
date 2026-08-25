import { IsEnum, IsLatitude, IsLongitude, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FavoritePlaceType, FavoritePlaceCategoria } from '../../security/entities/passenger-favorite-place.entity';

export class CreateFavoritePlaceDto {
  @ApiProperty({ enum: FavoritePlaceType }) @IsEnum(FavoritePlaceType) tipo: FavoritePlaceType;
  // Obrigatório só pra OUTRO — CASA/TRABALHO recebem o label padrão no
  // service se vier vazio (validado lá, não aqui, pra devolver mensagem
  // específica em vez de um 400 genérico).
  @ApiPropertyOptional() @IsOptional() @IsString() label?: string;
  @ApiProperty() @IsNotEmpty() @IsString() address: string;
  @ApiProperty() @IsLatitude() lat: number;
  @ApiProperty() @IsLongitude() lng: number;
  // Só relevante pra tipo=OUTRO — CASA/TRABALHO ignoram (já são a própria
  // categoria), ver comentário na entidade.
  @ApiPropertyOptional({ enum: FavoritePlaceCategoria }) @IsOptional() @IsEnum(FavoritePlaceCategoria) categoria?: FavoritePlaceCategoria;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) observacoes?: string;
}
