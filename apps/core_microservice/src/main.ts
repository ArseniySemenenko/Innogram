import { HttpAdapterHost, NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { ExceptionsFilter } from "./common/exceptions.filter.js";
import { WINSTON_MODULE_NEST_PROVIDER } from "nest-winston";
import cookieParser from 'cookie-parser';
import { ValidationPipe } from "@nestjs/common";

async function bootstrap() {
    const app = await NestFactory.create(AppModule);
    
    app.use(cookieParser());
    
  app.enableCors({
    origin: (process.env.CORE_CORS || "").split(",").map(o => o.trim()).filter(Boolean),
    credentials: true,    
  });

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
      })
  )

  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new ExceptionsFilter(httpAdapter));

  app.useLogger(app.get(WINSTON_MODULE_NEST_PROVIDER));

  await app.listen(process.env.CORE_PORT ?? 3000);
}
await bootstrap();
