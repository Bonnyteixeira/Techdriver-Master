import { IsUUID, IsEnum, IsInt, IsOptional, IsString, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RatingTarget } from '../entities/rating.entity';

export class CreateRatingDto {
  @ApiProperty() @IsUUID() rideId: string;
  @ApiProperty() @IsUUID() tenantId: string;
  @ApiProperty() @IsUUID() fromUserId: string;
  @ApiProperty() @IsUUID() toUserId: string;
  @ApiProperty({ enum: RatingTarget }) @IsEnum(RatingTarget) target: RatingTarget;
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) score: number;
  @ApiPropertyOptional() @IsOptional() @IsString() comment?: string;
}
