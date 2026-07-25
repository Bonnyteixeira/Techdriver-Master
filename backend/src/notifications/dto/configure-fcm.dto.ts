import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ConfigureFcmDto {
  @ApiProperty({ description: 'Conteúdo bruto do JSON da conta de serviço baixado no console do Firebase (Configurações do projeto → Contas de serviço → Gerar nova chave privada)' })
  @IsString()
  @IsNotEmpty()
  serviceAccountJson: string;
}
