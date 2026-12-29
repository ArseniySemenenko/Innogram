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

    async setValue(key: string , value: string , ttl: number) {
        return this.client.set(key, value, "EX", ttl);
    }

    async getValue(key: string) {
        return this.client.get(key);
    }

    async deleteValue(key: string) {
        return this.client.del(key);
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
        const timeout = 1000;
        const timeoutPromies = new Promise((res, rej) => {
            setTimeout(() => rej(new Error("Redis timeout error")), timeout);
        });
        try {
            const result = await Promise.race([this.client.ping(), timeoutPromies]);
            return result === "PONG";
        } catch {
            return false;
        }
    }

    async getAndDel(key: string) {
        return this.client.getdel(key);
    }
}
