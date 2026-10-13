import { IsString, IsOptional, IsEnum, IsNumber, IsDateString, Min, Max, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VeiculoCategoria } from '../entities/veiculo.entity';

export class CreateVeiculoDto {
  // Hardening V-01: mantido no shape por compatibilidade, mas IGNORADO pelo
  // service para papéis franquia (tenant vem do JWT); só a Matriz escolhe.
  @ApiProperty()
  @IsOptional()
  @IsString()
  tenantId?: string;

  // Hardening V-01b: `motoristaId` NÃO entra mais no cadastro genérico — a
  // associação passa exclusivamente pelo fluxo dedicado
  // (PATCH /veiculos/:id/vincular/:motoristaId), que valida tenant/existência/
  // aptidão/dupla-atribuição. Antes, um POST com motoristaId de outra franquia
  // criava um vínculo cross-tenant (confirmado ao vivo).

  @ApiProperty()
  @IsString()
  placa: string;

  @ApiProperty()
  @IsString()
  marca: string;

  @ApiProperty()
  @IsString()
  modelo: string;

  @ApiProperty()
  @IsNumber()
  @Min(1990)
  @Max(new Date().getFullYear() + 1)
  ano: number;

  @ApiProperty()
  @IsString()
  cor: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  renavam?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  chassi?: string;

  @ApiProperty({ enum: VeiculoCategoria })
  @IsEnum(VeiculoCategoria)
  categoria: VeiculoCategoria;

  @ApiPropertyOptional({ description: 'ServiceCategory.id — categoria de corrida (dinâmica) do veículo' })
  @IsOptional()
  @IsUUID()
  serviceCategoryId?: string;

  // Foto principal (frontal) — a mesma que o app e a listagem exibem. Antes não
  // existia aqui: com o ValidationPipe `forbidNonWhitelisted`, cadastrar um
  // veículo com foto pelo painel voltava 400 e o cadastro inteiro falhava.
  // Data URL é validada no service (tipo real pelos bytes + antivírus).
  @ApiPropertyOptional({ description: 'Foto principal: data URL (JPG/PNG/WEBP até 3 MB) ou endereço http(s)' })
  @IsOptional()
  @IsString()
  @MaxLength(4.5 * 1024 * 1024, { message: 'Foto maior que 3 MB — reduza antes de enviar.' })
  fotoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  vistoriaExpiry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  seguroExpiry?: string;
}
