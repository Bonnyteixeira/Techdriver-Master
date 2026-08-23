import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateFavoritePlaceDto } from './create-favorite-place.dto';

// Sem `tipo` — trocar CASA→TRABALHO num favorito existente não faz sentido
// (o passageiro cria um novo do tipo certo); update é só endereço/label.
export class UpdateFavoritePlaceDto extends PartialType(OmitType(CreateFavoritePlaceDto, ['tipo'] as const)) {}
