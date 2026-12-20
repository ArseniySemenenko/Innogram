import { Module, NestModule ,MiddlewareConsumer } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PostsModule } from './posts/posts.module.js';
import { CommentsModule } from './comments/comments.module.js';
import { ChatsModule } from './chats/chats.module.js';
import { WinstonModule, utilities } from "nest-winston";
import * as winston from "winston";
import { HttpLoggerMiddleware } from './common/middleware/http-logger.middleware.js';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from "@nestjs/config";

@Module({
    imports: [PrismaModule, PostsModule, CommentsModule,
        ConfigModule.forRoot({isGlobal: true}),
        ChatsModule, WinstonModule.forRoot({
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
          }),

    ]
}), AuthModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule implements NestModule{
    configure(consumer: MiddlewareConsumer) {
        consumer.apply(HttpLoggerMiddleware).forRoutes("*");
    }
}
