import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HelpCategory } from './entities/help-category.entity';
import { HelpArticle } from './entities/help-article.entity';
import { HelpFaqItem } from './entities/help-faq-item.entity';
import { HelpArticleFavorite } from './entities/help-article-favorite.entity';
import { HelpArticleFeedback } from './entities/help-article-feedback.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { HelpArticlesService } from './help-articles.service';
import { HelpArticlesAdminController } from './help-articles-admin.controller';
import { HelpArticlesDriverController } from './help-articles-driver.controller';
import { HelpArticlesPassengerController } from './help-articles-passenger.controller';

@Module({
  imports: [TypeOrmModule.forFeature([HelpCategory, HelpArticle, HelpFaqItem, HelpArticleFavorite, HelpArticleFeedback, Motorista, Passageiro])],
  controllers: [HelpArticlesAdminController, HelpArticlesDriverController, HelpArticlesPassengerController],
  providers: [HelpArticlesService],
  exports: [HelpArticlesService],
})
export class HelpArticlesModule {}
