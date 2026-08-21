import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Mesmos 3 valores do `ThemeMode` do Theme Engine mobile (BR-THEME-011: a
// lista aqui cresce junto quando um novo tema ganhar paleta própria em
// mobile/src/shared/theme/themes/).
export const THEME_MODES = ['light', 'dark', 'gold'] as const;

export class UpdateMyThemeDto {
  @ApiProperty({ example: 'dark', enum: THEME_MODES })
  @IsIn(THEME_MODES)
  theme: string;
}
