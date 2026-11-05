import { IsUUID, IsEnum, IsInt, IsOptional, IsString, Min, Max, IsArray, ArrayMaxSize, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RatingTarget } from '../entities/rating.entity';
import { RATING_TAGS_MAX } from '../rating-tags';

// fromUserId/toUserId/tenantId nunca vêm do cliente (P7 hardening — antes
// disso, qualquer usuário autenticado podia registrar uma avaliação se
// passando por outra pessoa, contra qualquer alvo, em qualquer corrida).
// RatingsService.create resolve os três a partir do JWT + da corrida real.
export class CreateRatingDto {
  @ApiProperty() @IsUUID() rideId: string;
  @ApiProperty({ enum: RatingTarget }) @IsEnum(RatingTarget) target: RatingTarget;
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) score: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) comment?: string;
  // F7-03: códigos do catálogo RATING_TAGS do alvo (validados no service).
  @ApiPropertyOptional({ type: [String], maxItems: RATING_TAGS_MAX })
  @IsOptional() @IsArray() @ArrayMaxSize(RATING_TAGS_MAX) @IsString({ each: true }) @MaxLength(40, { each: true })
  tags?: string[];
}
