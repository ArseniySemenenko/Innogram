import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Redis } from "ioredis";

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy{
    private readonly logger = new Logger("REDIS");
    private readonly client: Redis;

    constructor() {
        this.client = new Redis(
            process.env.REDIS_URL || "",
            {
                lazyConnect: true,
                maxRetriesPerRequest: 3,
                enableReadyCheck: true,
            },
        );

        this.client.on("error", (error: Error) => {
            this.logger.error(error.message);
        });
    }

    async onModuleInit() {
        await this.client.connect();
        this.logger.log("CONNECTED");
    }

    async onModuleDestroy() {
        if (this.client.status === "end") return;
        try {
            await this.client.quit();
        } catch {
            this.client.disconnect();
        }
    }

    async healthCheck() {
        try {
            return await this.client.ping() === "PONG";
        } catch {
            return false;
        }
    }
}
