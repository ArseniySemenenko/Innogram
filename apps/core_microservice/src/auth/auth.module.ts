import { Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { HttpModule } from "@nestjs/axios";
import { ConfigModule, ConfigService } from '@nestjs/config';
import { jwtConfig } from './config/jwt.config.js';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './guards/auth.guard.js';

@Module({
    imports: [
        HttpModule.registerAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService) => ({
                baseURL: config.getOrThrow<string>("AUTH_SERVICE_URL"),
                timeout: 5000,
                maxRedirects: 0,
                validateStatus: () => true,
            })
        }),

        ConfigModule.forFeature(jwtConfig)
    ],
  controllers: [AuthController],
    providers: [AuthService,
        {
            provide: APP_GUARD, useClass: AuthGuard,
        },
    ],
})
export class AuthModule {}
