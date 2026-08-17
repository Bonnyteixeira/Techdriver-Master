import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class PushTokenDto {
  @ApiProperty({ description: 'Token nativo do dispositivo (Notifications.getDevicePushTokenAsync no app) — usado por fcm.service.ts pra enviar push de verdade' })
  @IsString()
  @IsNotEmpty()
  fcmToken: string;
}
