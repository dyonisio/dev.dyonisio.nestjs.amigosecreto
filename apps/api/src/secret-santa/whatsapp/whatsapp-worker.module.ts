import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggerModule } from 'nestjs-pino';
import { buildLoggerOptions } from '../../common/logging/logger.config';
import configuration from '../../config/configuration';
import { validateEnv } from '../../config/env.validation';
import { buildTypeOrmOptions } from '../../database/typeorm.config';
import { WahaService } from '../waha.service';

/**
 * Aplicação mínima do worker de WhatsApp: configuração, logs, WahaService e conexão leve
 * ao banco para registrar `drawWhatsappSentAt` ao confirmar entrega das mensagens do sorteio.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({ inject: [ConfigService], useFactory: buildLoggerOptions }),
    TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory: buildTypeOrmOptions }),
  ],
  providers: [WahaService],
})
export class WhatsappWorkerModule {}
