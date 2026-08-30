import { PartialType } from '@nestjs/swagger';
import { IsNumber, Min, IsOptional, IsArray, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateServiceCategoryDto } from './create-service-category.dto';

// CAT-04 — corpo do POST /service-categories/simulate: os campos da categoria
// (ainda não persistida) + a corrida hipotética.
export class SimulateServiceCategoryDto extends PartialType(CreateServiceCategoryDto) {
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  km: number;

  @IsNumber()
  @Min(0)
  @Type(() => Number)
  minutos: number;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  serviceOptionIds?: string[];
}
