import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HelpContent } from './entities/help-content.entity';
import { HelpContentVersion } from './entities/help-content-version.entity';
import { HelpContentService } from './help-content.service';
import { HelpContentController } from './help-content.controller';

@Module({
  imports: [TypeOrmModule.forFeature([HelpContent, HelpContentVersion])],
  controllers: [HelpContentController],
  providers: [HelpContentService],
  exports: [HelpContentService],
})
export class HelpContentModule {}
