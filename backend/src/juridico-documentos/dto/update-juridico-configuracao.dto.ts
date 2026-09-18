import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { JURIDICO_UPLOAD_TAMANHO_MAXIMO_MB_ABSOLUTO } from '../entities/juridico-configuracao.entity';

export class UpdateJuridicoConfiguracaoDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() alerta90Dias?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() alerta60Dias?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() alerta30Dias?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() alerta15Dias?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() alerta7Dias?: boolean;

  // Nunca pode configurar acima do teto real do validador de upload — a
  // configuração só pode RESTRINGIR (ex.: uma franquia mais conservadora
  // limitando a 5MB), nunca prometer um limite que o backend não cumpre.
  @ApiPropertyOptional({ maximum: JURIDICO_UPLOAD_TAMANHO_MAXIMO_MB_ABSOLUTO })
  @IsOptional() @IsInt() @Min(1) @Max(JURIDICO_UPLOAD_TAMANHO_MAXIMO_MB_ABSOLUTO)
  uploadTamanhoMaximoMb?: number;

  @ApiPropertyOptional() @IsOptional() @IsString() uploadTiposPermitidos?: string;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(30) retencaoArquivosDias?: number;
}
