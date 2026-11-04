import { IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsArray, ValidateNested, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PagamentoMetodo } from '../entities/corrida.entity';

// Parada intermediária — sem uso real ainda (nenhum fluxo do passageiro
// envia isto hoje), mas já prepara a estrutura pro `Corrida.paradas` que a
// Tela de Oferta do motorista já sabe exibir condicionalmente.
export class ParadaDto {
  @ApiProperty()
  @IsString()
  endereco: string;

  @ApiProperty()
  @IsNumber()
  lat: number;

  @ApiProperty()
  @IsNumber()
  lng: number;
}

export class CreateCorridaDto {
  @ApiProperty()
  @IsUUID()
  tenantId: string;

  @ApiProperty()
  @IsUUID()
  passageiroId: string;

  @ApiProperty()
  @IsString()
  origemEndereco: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  origemLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  origemLng?: number;

  @ApiProperty()
  @IsString()
  destinoEndereco: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  destinoLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  destinoLng?: number;

  @ApiPropertyOptional({ enum: PagamentoMetodo })
  @IsOptional()
  @IsEnum(PagamentoMetodo)
  pagamentoMetodo?: PagamentoMetodo;

  // F3-02 / TELA-16 — qual cartão salvo cobrar (passenger_card_tokens.id, do
  // próprio passageiro — conferido no servidor). Ausente = cartão principal.
  @ApiPropertyOptional({ description: 'Cartão escolhido (id de GET /passengers/me/cards). Ausente = principal.' })
  @IsOptional()
  @IsUUID()
  cartaoId?: string;

  // Categoria real do serviço solicitado — sem isso, regras de Tarifa
  // Dinâmica com aplicação ESPECIFICAS (por categoria) não têm como ser
  // resolvidas no fechamento automático da corrida (ver DynamicFaresService.calcularAcrescimoTotal).
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoriaId?: string;

  // Serviços Personalizados solicitados (CustomService.id) — catálogo real já
  // usado no autocadastro do motorista, nunca um serviço fixo. Opcional:
  // nenhum selecionado é um pedido válido (corrida sem adicional nenhum).
  @ApiPropertyOptional({ type: [String], description: 'CustomService.id dos Serviços Personalizados solicitados' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  serviceOptionIds?: string[];

  @ApiPropertyOptional({ type: [ParadaDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParadaDto)
  paradas?: ParadaDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  observacaoPassageiro?: string;

  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // `solicitarUpload`) — URLs de mídia já enviadas via upload real da
  // plataforma (nunca recebe binário aqui). Serviço com `solicitarUpload`
  // exige ao menos 1 item — ver CorridasService.create().
  @ApiPropertyOptional({ type: [String], description: 'URLs de foto/comprovante já enviados, exigidos por algum serviço com solicitarUpload' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  anexos?: string[];

  // Código do cupom (opcional — POST /cupons/validar já foi chamado antes, na
  // tela de Solicitar Corrida, só pra pré-visualização). Validado de verdade
  // aqui em CorridasService.create() contra o tenant/categoria da corrida —
  // código inválido/expirado/de outra franquia rejeita a criação com 400. O
  // desconto em si só é calculado e CONSUMIDO no fechamento (finalizar()),
  // atomicamente, via CuponsService.registrarUsoAtomico — nunca na criação
  // (a corrida pode ser cancelada antes, e um uso consumido não se devolve).
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  cupomCodigo?: string;
}
