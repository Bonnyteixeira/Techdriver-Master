import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

// "Editar Perfil" (app passageiro) — espelha motoristas/dto/update-my-profile.dto.ts.
// CPF e data de nascimento propositalmente NÃO estão aqui (somente leitura,
// mesmo motivo do motorista: dado sensível de identidade não deve ser trocado
// livremente pelo próprio usuário). Sexo/estado civil/nacionalidade também
// ficam de fora — não existem no cadastro do passageiro (Passageiro não tem
// essas colunas, diferente de Motorista).
//
// telefone/e-mail também ficam de fora (BR-PERFIL-004/005) — diferente do
// motorista, aqui essas trocas exigem confirmação por código e passam pelos
// fluxos dedicados (requestPhoneChange/confirmPhoneChange,
// requestEmailChange/confirmEmailChange), nunca por PATCH direto.
export class UpdateMyProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(9) zipCode?: string;
  @ApiPropertyOptional({ description: 'Logradouro' }) @IsOptional() @IsString() @MaxLength(150) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) addressNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) addressComplement?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) neighborhood?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2) state?: string;
}
