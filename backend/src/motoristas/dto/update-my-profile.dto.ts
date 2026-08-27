import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Sexo } from '../../driver-registration/dto/register-driver.dto';

// "Editar Perfil" (app motorista) — self-service, BR-PROF-002/003/004: CPF e
// data de nascimento propositalmente NÃO estão aqui (somente leitura, exigem
// aprovação administrativa — ver doc/10 e o admin UpdateMotoristaDto, que é
// um DTO diferente, de uso exclusivo da gestão). Modalidades/categoria/status
// também ficam de fora — controladas pela franquia, não pelo motorista.
//
// telefone PRINCIPAL/e-mail também ficam de fora (BR-PERFIL-004/005, achado
// de auditoria — o motorista tinha um padrão de segurança mais fraco que o
// passageiro pro mesmo tipo de dado sensível) — essas trocas exigem
// confirmação por código e passam pelos fluxos dedicados
// (requestPhoneChange/confirmPhoneChange, requestEmailChange/confirmEmailChange),
// nunca por PATCH direto. `phoneSecondary` continua livre — é só um contato
// extra, sem uso em login/2FA.
export class UpdateMyProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) phoneSecondary?: string;

  @ApiPropertyOptional({ enum: Sexo }) @IsOptional() @IsIn(Object.values(Sexo)) sexo?: Sexo;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) estadoCivil?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) nacionalidade?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(9) zipCode?: string;
  @ApiPropertyOptional({ description: 'Logradouro' }) @IsOptional() @IsString() @MaxLength(150) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) addressNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) addressComplement?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) neighborhood?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2) state?: string;
}
