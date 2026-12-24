import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { buildLoggerOptions } from '../../common/logging/logger.config';
import configuration from '../../config/configuration';
import { validateEnv } from '../../config/env.validation';
import { WahaService } from '../waha.service';

/**
 * Aplicação mínima do worker de WhatsApp: só configuração, logs e WahaService.
 * Sem banco nem HTTP — cold start mínimo na AWS Lambda.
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
  ],
  providers: [WahaService],
})
export class WhatsappWorkerModule {}
