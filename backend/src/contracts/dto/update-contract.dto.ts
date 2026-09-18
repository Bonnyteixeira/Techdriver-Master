import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateContractDto } from './create-contract.dto';

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// ContractsService.update() fazia Object.assign(contract, dto) com
// `Partial<CreateContractDto>`, que inclui `tenantId` (campo legítimo na
// CRIAÇÃO — a Matriz escolhe o tenant do contrato). Reproduzido ao vivo:
// PATCH /contracts/:id com { tenantId: "<outro-tenant>" } movia o contrato
// de dono de verdade, sem nenhum rastro de "transferência" na auditoria (só
// um CONTRACT_EDICAO genérico). Mesmo padrão já usado corretamente em
// UpdateJuridicoDocumentoDto — `tenantId` nunca é um campo de edição.
export class UpdateContractDto extends PartialType(OmitType(CreateContractDto, ['tenantId'] as const)) {}
