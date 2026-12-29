import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { UsersModule } from "../users/users.module.js";
import { TokensService } from './tokens/tokens.service.js';
import { PrismaModule } from "../prisma/prisma.module.js";
import { JwtModule } from "@nestjs/jwt";
import { ConfigModule } from "@nestjs/config";
import { jwtConfig } from "./config/jwt.config.js";
import { SessionsService } from './sessions/sessions.service.js';
import { PassportModule } from "@nestjs/passport";
import { GoogleStrategy } from "./strategys/google.strategy.js";
import { GoogleAuthGuard } from "./guards/google-auth.guard.js";
import { OauthGoogleService } from "./oauth-google/oauth-google.service.js";
import { OauthStateService } from "./oauth-google/oauth-state/oauth-state.service.js";

@Module({
    imports: [UsersModule, PrismaModule, JwtModule.register({}),
        ConfigModule.forFeature(jwtConfig), PassportModule,
    ],
  controllers: [AuthController],
  providers: [AuthService, TokensService, SessionsService, GoogleStrategy, GoogleAuthGuard, OauthGoogleService, OauthStateService],
})
export class AuthModule {}
