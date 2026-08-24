import { IsUUID, IsEnum, IsInt, IsOptional, IsString, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RatingTarget } from '../entities/rating.entity';

// fromUserId/toUserId/tenantId nunca vêm do cliente (P7 hardening — antes
// disso, qualquer usuário autenticado podia registrar uma avaliação se
// passando por outra pessoa, contra qualquer alvo, em qualquer corrida).
// RatingsService.create resolve os três a partir do JWT + da corrida real.
export class CreateRatingDto {
  @ApiProperty() @IsUUID() rideId: string;
  @ApiProperty({ enum: RatingTarget }) @IsEnum(RatingTarget) target: RatingTarget;
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) score: number;
  @ApiPropertyOptional() @IsOptional() @IsString() comment?: string;
}
