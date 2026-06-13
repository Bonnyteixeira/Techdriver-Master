import { IsNotEmpty, IsObject } from 'class-validator';

export class UpsertContentDto {
  @IsObject()
  @IsNotEmpty()
  content: Record<string, any>;
}
