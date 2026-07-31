import { IsIn, IsUrl } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Fase 5 (pentest — achado real): POST /motoristas/:id/documents aceitava
// `documentUrl` como string livre, sem nenhuma validação de esquema/formato
// (diferente do fluxo de upload base64 em driver-documents, protegido por
// IsSafeFileBase64/magic bytes) — um valor `javascript:`/`data:` gravado em
// cnhFrontUrl/cnhBackUrl/addressProofUrl/profilePhotoUrl seria uma XSS
// armazenada latente no primeiro componente do painel que renderizar esse
// campo como link/imagem. IsUrl restringe a protocolo http/https.
export class SubmitDriverDocumentDto {
  @ApiProperty({ enum: ['cnh_front', 'cnh_back', 'address_proof', 'profile_photo'] })
  @IsIn(['cnh_front', 'cnh_back', 'address_proof', 'profile_photo'])
  documentType: string;

  @ApiProperty()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  documentUrl: string;
}
