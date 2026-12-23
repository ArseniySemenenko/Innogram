import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { AppService } from './app.service.js';
import { Public } from './auth/decorators/public.decorator.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

    @Public()
    @Get("health")
    async health() {
        if (!await this.appService.healthCheck()) throw new ServiceUnavailableException();
        return { status: "ok" };
    }
}
