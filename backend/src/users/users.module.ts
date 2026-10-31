import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { User } from './entities/user.entity';
import { LanguagesModule } from '../languages/languages.module';
import { StorageModule } from '../storage/storage.module';
import { UserAvatarService } from './user-avatar.service';
import { UserAvatarController } from './user-avatar.controller';

// Global pelo mesmo motivo de TenantsModule: ModuleAccessGuard (AccessControlModule,
// também @Global()) injeta UsersService pra checar User.permissoes, e como o guard é
// consumido via @UseGuards() em todo controller que usa @RequireModule, precisa que
// UsersService esteja no pool de providers globais — não basta AccessControlModule
// importar UsersModule localmente.
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User]), LanguagesModule, StorageModule],
  controllers: [UsersController, UserAvatarController],
  providers: [UsersService, UserAvatarService],
  exports: [UsersService],
})
export class UsersModule {}
