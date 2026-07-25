import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateHelpContentDto } from './create-help-content.dto';

// `codigo` não é editável após criado — é a chave estável que o frontend
// referencia em <GlobalHelp helpKey="..." /> espalhado pelo código das telas;
// trocar silenciosamente quebraria todos os pontos de uso já publicados.
export class UpdateHelpContentDto extends PartialType(OmitType(CreateHelpContentDto, ['codigo'] as const)) {}
