import { Inject, Injectable } from '@nestjs/common';
import { TokensService } from '../tokens/tokens.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { createHash, randomUUID } from 'node:crypto';
import { jwtConfig} from '../config/jwt.config.js';
import type { ConfigType } from '@nestjs/config';

interface StoredSession{
    userId: string;
    refreshTokenHash: string;
    createdAt: string;
    updatedAt: string;
}

@Injectable()
export class SessionsService {
    constructor(
        private readonly tokens: TokensService,
        private readonly redis: RedisService,
        @Inject(jwtConfig.KEY)
        private readonly config: ConfigType<typeof jwtConfig>
    ) { }
    
    async createSession(userId: string, email: string) {
        const now = Date.now().toString();
        const sid = randomUUID();
        const { accessToken, refreshToken } = await this.tokens.generateTokens(userId, email, sid);
        const refreshTokenHash = createHash("sha256").update(refreshToken).digest('base64');
        
        const session: StoredSession = {
            userId: userId,
            refreshTokenHash: refreshTokenHash,
            createdAt: now,
            updatedAt: now,
        }

        //write session to redis
        await this.redis.setValue(sid, JSON.stringify(session), this.config.refreshTtl);

        return { accessToken, refreshToken }; //return tokens to client
    }
}
