import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { UsersModule } from "../users/users.module.js";
import { TokensService } from './tokens/tokens.service.js';
import { PrismaModule } from "../prisma/prisma.module.js";
import { JwtModule } from "@nestjs/jwt";
<<<<<<< HEAD
import { ConfigModule } from "@nestjs/config";
import { jwtConfig } from "./config/jwt.config.js";
=======
>>>>>>> 39582ea (feat(auth): redis sessions and refreshTokenHash storage)
import { SessionsService } from './sessions/sessions.service.js';

@Module({
    imports: [UsersModule, PrismaModule, JwtModule.register({}),
        ConfigModule.forFeature(jwtConfig),
    ],
  controllers: [AuthController],
  providers: [AuthService, TokensService, SessionsService],
})
export class AuthModule {}
