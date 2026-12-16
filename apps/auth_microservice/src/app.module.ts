import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { WinstonModule, utilities } from "nest-winston";
import * as winston from "winston";
import { HttpLoggerMiddleware } from './common/middleware/http-logger.middleware.js';
import { RedisModule } from './redis/redis.module.js';
import { ConfigModule } from "@nestjs/config";

@Module({
    imports: [PrismaModule, AuthModule, UsersModule,
        ConfigModule.forRoot({isGlobal: true}),
        WinstonModule.forRoot({
        transports: [
            new winston.transports.Console({
                format: winston.format.combine(
                    winston.format.timestamp(),
                    winston.format.ms(),
                    utilities.format.nestLike("AUTH", {
                        colors: true,
                        prettyPrint: true,
                    })
              ),
            }),

            new winston.transports.File({
                filename: "logs/errors.log",
                level: "error",
                format: winston.format.combine(
                    winston.format.timestamp(),
                    winston.format.json(),
                )
            })
      ]
  }), RedisModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule{
    configure(consumer: MiddlewareConsumer) {
        consumer.apply(HttpLoggerMiddleware).forRoutes("*");
    }
}
