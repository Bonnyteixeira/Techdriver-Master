import { IsIn, IsInt, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Mesmos 10 ids de mobile/src/modules/driver/sounds/soundLibrary.ts
// (BR-SOUND-010: a lista cresce junto quando um novo som ganhar asset real).
export const NOTIFICATION_SOUND_IDS = [
  'sino-suave',
  'marimba-alegre',
  'ding-classico',
  'duplo-toque',
  'xilofone',
  'sino-grave',
  'alerta-suave',
  'cascata',
  'pulso',
  'toque-rapido',
] as const;

export const VIBRATION_MODES = ['off', 'short', 'medium', 'strong'] as const;

export class UpdateMyNotificationPreferencesDto {
  @ApiProperty({ example: 'sino-suave', enum: NOTIFICATION_SOUND_IDS })
  @IsIn(NOTIFICATION_SOUND_IDS)
  notificationSoundId: string;

  @ApiProperty({ example: 100, minimum: 0, maximum: 100 })
  @IsInt()
  @Min(0)
  @Max(100)
  notificationVolume: number;

  @ApiProperty({ example: 'medium', enum: VIBRATION_MODES })
  @IsIn(VIBRATION_MODES)
  vibrationMode: string;
}
