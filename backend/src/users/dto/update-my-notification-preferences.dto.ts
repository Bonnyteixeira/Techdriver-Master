import { IsIn, IsInt, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Mesmos 10 ids de mobile/src/modules/driver/sounds/soundLibrary.ts
// (BR-SOUND-010: a lista cresce junto quando um novo som ganhar asset real).
// Segunda leva (mais fortes/perceptíveis) — ver
// mobile/scripts/generate-notification-sounds.js — substitui os 10 ids
// antigos por completo; a migration 1700000085000 remapeia linhas antigas.
export const NOTIFICATION_SOUND_IDS = [
  'classic_ring',
  'digital_ring',
  'modern_bell',
  'crystal',
  'pulse_ring',
  'dynamic_tone',
  'premium_bell',
  'smart_alert',
  'classic_digital',
  'priority_ring',
] as const;

export const VIBRATION_MODES = ['off', 'short', 'medium', 'strong'] as const;

export const NOTIFICATION_REPEAT_MODES = ['once', 'twice', 'thrice', 'until_interaction'] as const;

export class UpdateMyNotificationPreferencesDto {
  @ApiProperty({ example: 'classic_ring', enum: NOTIFICATION_SOUND_IDS })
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

  // BR-SOUND-003 — som dedicado de Nova Corrida, independente do geral acima.
  @ApiProperty({ example: 'priority_ring', enum: NOTIFICATION_SOUND_IDS })
  @IsIn(NOTIFICATION_SOUND_IDS)
  newRideSoundId: string;

  // BR-SOUND-010 — repetição do alerta; 'until_interaction' tem timeout de
  // segurança aplicado no app (nunca toca indefinidamente).
  @ApiProperty({ example: 'twice', enum: NOTIFICATION_REPEAT_MODES })
  @IsIn(NOTIFICATION_REPEAT_MODES)
  notificationRepeatMode: string;
}
