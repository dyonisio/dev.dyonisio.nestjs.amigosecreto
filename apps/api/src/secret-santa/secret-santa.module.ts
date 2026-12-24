import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TwoFactorModule } from '../auth/two-factor/two-factor.module';
import { MailModule } from '../mail/mail.module';
import { SessionsModule } from '../sessions/sessions.module';
import { UsersModule } from '../users/users.module';
import { SecretSantaExclusion } from './entities/secret-santa-exclusion.entity';
import { SecretSantaGroup } from './entities/secret-santa-group.entity';
import { SecretSantaParticipant } from './entities/secret-santa-participant.entity';
import { SecretSantaQuestion } from './entities/secret-santa-question.entity';
import { SecretSantaWhatsappContact } from './entities/secret-santa-whatsapp-contact.entity';
import { SecretSantaPublicController } from './secret-santa-public.controller';
import { SecretSantaController } from './secret-santa.controller';
import { SecretSantaService } from './secret-santa.service';
import { WahaService } from './waha.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SecretSantaGroup,
      SecretSantaParticipant,
      SecretSantaExclusion,
      SecretSantaQuestion,
      SecretSantaWhatsappContact,
    ]),
    TwoFactorModule,
    SessionsModule,
    UsersModule,
    MailModule,
  ],
  controllers: [SecretSantaController, SecretSantaPublicController],
  providers: [SecretSantaService, WahaService],
  exports: [SecretSantaService, WahaService],
})
export class SecretSantaModule {}
