import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Redis } from "ioredis";

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy{
    private readonly logger = new Logger("REDIS");
    private readonly redis: Redis;

    constructor() {
        this.redis = new Redis(
            process.env.REDIS_URL || "",
            {
                lazyConnect: true,
                maxRetriesPerRequest: 3,
                enableReadyCheck: true,
            },
        );

        this.redis.on("error", (error: Error) => {
            this.logger.error(error.message);
        });
    }

    async compareAndSet(key: string, storedValue: string , newValue: string, ttl: number, maxRetries = 5) {
        const client = this.redis.duplicate();
        client.on("error", (error: Error) => {
            this.logger.error(error.message);
        });
        
        try {
            await client.connect();
            for (let attempt = 1; attempt <= maxRetries; attempt++){
                await client.watch(key);

                const currentValue = await client.get(key);
                if (currentValue !== storedValue) {
                    await client.unwatch();
                    return false;
                }
        
                const result = await client
                    .multi()
                    .set(key, newValue, 'EX', ttl)
                    .exec();
                
                if (result === null) {
                    continue;
                } 

                const firstCommand = result[0];
                if (!firstCommand) {
                  throw new Error('Unexpected empty transaction result');
                }
                
                const [cmdError , cmdResult] = firstCommand;
                if (cmdError) {
                  throw cmdError;
                }

                return cmdResult;
            }

            throw new Error("Redis transaction: max retries done");
        }
        finally {
            client.disconnect();
        }
        
    }

    async getValue(key: string) {
        return this.redis.get(key);
    }

    async compareAndDelete(key: string, storedValue: string , maxRetries = 5) {
        const client = this.redis.duplicate();
        client.on("error", (error: Error) => {
            this.logger.error(error.message);
        });
        
        try {
            await client.connect();
            for (let attempt = 1; attempt <= maxRetries; attempt++){
                await client.watch(key);

                const currentValue = await client.get(key);
                if (currentValue !== storedValue) {
                    await client.unwatch();
                    return false;
                }
        
                const result = await client
                    .multi()
                    .del(key)
                    .exec();
                
                if (result === null) {
                    continue;
                } 

                const firstCommand = result[0];
                if (!firstCommand) {
                  throw new Error('Unexpected empty transaction result');
                }
                
                const [cmdError , cmdResult] = firstCommand;
                if (cmdError) {
                  throw cmdError;
                }

                return cmdResult;
            }

            throw new Error("Redis transaction: max retries done");
        }
        finally {
            client.disconnect();
        }
        
    }

    async setValue(key: string, value: string, ttl: number) {
        return this.redis.set(key, value, 'EX', ttl);
    }
    
    async onModuleInit() {
        await this.redis.connect();
        this.logger.log("CONNECTED");
    }

    async onModuleDestroy() {
        if (this.redis.status === "end") return;
        try {
            await this.redis.quit();
        } catch {
            this.redis.disconnect();
        }
    }

    async healthCheck() {
        const timeout = 1000;
        const timeoutPromise = new Promise((res, rej) => {
            setTimeout(() => rej(new Error("Redis timeout error")), timeout);
        });
        try {
            const result = await Promise.race([this.redis.ping(), timeoutPromise]);
            return result === "PONG";
        } catch {
            return false;
        }
    }
}
