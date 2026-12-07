import { Module, MiddlewareConsumer } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { WinstonModule, utilities } from "nest-winston";
import * as winston from "winston";
import { HttpLoggerMiddleware } from './common/middleware/http-logger.middleware.js';

@Module({
  imports: [PrismaModule, NotificationsModule, WinstonModule.forRoot({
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
})],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {
    configure(consumer: MiddlewareConsumer) {
        consumer.apply(HttpLoggerMiddleware).forRoutes("*");
    }
}
