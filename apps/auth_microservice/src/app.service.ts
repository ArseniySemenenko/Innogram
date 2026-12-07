import { Injectable } from "@nestjs/common";
import { PrismaService } from "./prisma/prisma.service.js";
import { RedisService } from "./redis/redis.service.js";

@Injectable()
export class AppService {

    constructor(
        private readonly prisma: PrismaService,
        private readonly redis: RedisService,
    ) { }
    
    async healthCheck() {
        const [postgres, redis] = await Promise.all([
            this.prisma.healthCheck(),
            this.redis.healthCheck(),
        ])

        return postgres && redis;
    }
}
