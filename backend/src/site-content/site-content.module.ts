import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SiteContent } from './entities/site-content.entity';
import { SiteContentVersion } from './entities/site-content-version.entity';
import { SiteMedia } from './entities/site-media.entity';
import { SiteLead } from './entities/site-lead.entity';
import { SiteContentService } from './site-content.service';
import { SiteMediaService } from './site-media.service';
import { SiteLeadsService } from './site-leads.service';
import { SiteContentController } from './site-content.controller';
import { SiteContentPublicController } from './site-content-public.controller';
import { CompanyModule } from '../company/company.module';
import { StorageModule } from '../storage/storage.module';

// Site Institucional — conteúdo editável do site público pelo Painel Master.
// Reaproveita CompanyService (redes sociais e contatos da Matriz, mesma fonte
// da tela "Sobre" do app) e StorageService (imagens), sem duplicar tabelas.
@Module({
  imports: [TypeOrmModule.forFeature([SiteContent, SiteContentVersion, SiteMedia, SiteLead]), CompanyModule, StorageModule],
  controllers: [SiteContentController, SiteContentPublicController],
  providers: [SiteContentService, SiteMediaService, SiteLeadsService],
})
export class SiteContentModule {}
