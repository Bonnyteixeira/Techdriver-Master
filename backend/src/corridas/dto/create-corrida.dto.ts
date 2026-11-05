import {
  IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsArray, ValidateNested, MaxLength,
  ArrayMaxSize, IsLatitude, IsLongitude, IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PagamentoMetodo } from '../entities/corrida.entity';

// P0-14 — teto de paradas intermediárias por corrida, validado no servidor (o
// app também limita a 3, mas o limite que vale é este). Usado pelo create e
// pela estimativa, para as duas nunca divergirem.
export const MAX_PARADAS_CORRIDA = 3;

// Parada intermediária (origem → paradas → destino). O contrato é `endereco`
// — o mesmo nome gravado em `Corrida.paradas` e lido pela oferta do motorista.
// O app mandava `address`, que o `forbidNonWhitelisted` do main.ts recusava
// com 400: nenhuma corrida com parada chegava a ser criada.
export class ParadaDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  endereco: string;

  @ApiProperty()
  @IsNumber()
  @IsLatitude()
  lat: number;

  @ApiProperty()
  @IsNumber()
  @IsLongitude()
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

  @ApiPropertyOptional({ type: [ParadaDto], maxItems: MAX_PARADAS_CORRIDA })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PARADAS_CORRIDA, { message: `No máximo ${MAX_PARADAS_CORRIDA} paradas por corrida.` })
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

  // RN-041 / P0-12 — `quoteId` devolvido por POST /corridas/estimar. Obrigatório
  // para PASSENGER: a corrida cobra o preço travado na cotação (validade de
  // COTACAO_TTL_SEGUNDOS), conferido contra os pontos/categoria/serviços/cupom
  // desta requisição. Ver CotacaoService.
  @ApiPropertyOptional({ description: 'Cotação (quoteId) emitida por POST /corridas/estimar' })
  @IsOptional()
  @IsUUID()
  quoteId?: string;
}
