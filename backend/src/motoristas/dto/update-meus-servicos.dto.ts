import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

/** "Meus serviços" (app do motorista): a lista COMPLETA dos serviços que ele aceita oferecer. */
export class UpdateMeusServicosDto {
  @ApiProperty({ type: [String], description: 'Ids dos serviços personalizados aceitos (lista completa; vazia = nenhum)' })
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsUUID('4', { each: true })
  servicoIds: string[];
}
