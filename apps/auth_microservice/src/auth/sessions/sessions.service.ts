import { Inject, Injectable } from '@nestjs/common';
import { TokensService } from '../tokens/tokens.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { jwtConfig} from '../config/jwt.config.js';
import type { ConfigType } from '@nestjs/config';
import { RefreshTokensDto } from '../dto/refresh-tokens.dto.js';
import { UnauthorizedException } from '@nestjs/common';
import { ValidUserDto } from '../dto/valid-user.dto.js';

export interface StoredSession{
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

    async validateSession(accessToken: string): Promise<ValidUserDto> {
        const payload = await this.tokens.verifyAccessToken(accessToken);
        const storedSession: StoredSession | null = await this.getSession(payload.sid);

        if (!storedSession || payload.sub !== storedSession.userId) {
            throw new UnauthorizedException("Invalid access token");
        }

        return {
            userId: storedSession.userId,
            email: payload.email,
        }
    }
    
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

    async refreshSession(dto: RefreshTokensDto) {
        const payload = await this.tokens.verifyRefreshToken(dto.refreshToken);
        const storedSession: StoredSession | null = await this.getSession(payload.sid);
        if (!storedSession) throw new UnauthorizedException("Invalid token");
        
        if (await this.compareTokens(dto.refreshToken, storedSession.refreshTokenHash)) {
            const { accessToken, refreshToken } = await this.tokens.generateTokens(storedSession.userId, payload.email, payload.sid);

            const newSession: StoredSession = {
                ...storedSession,
                refreshTokenHash: await createHash("sha256").update(refreshToken).digest("base64"),
                updatedAt: Date.now().toString(),
            }

            await this.redis.setValue(payload.sid, JSON.stringify(newSession), this.config.refreshTtl);
            return { accessToken, refreshToken }; //return new tokens to client
        }

        throw new UnauthorizedException("Invalid token");
    }

    async removeSession(dto: RefreshTokensDto) {
        const payload = await this.tokens.verifyRefreshToken(dto.refreshToken);
        const storedSession: StoredSession | null = await this.getSession(payload.sid);
        if (!storedSession) throw new UnauthorizedException("Invalid token");
        
        if (await this.compareTokens(dto.refreshToken, storedSession.refreshTokenHash)) {
            return await this.redis.deleteValue(payload.sid);
        }

        return new UnauthorizedException("Invalid token");
    }

    async getSession(sid: string) {
        const raw = await this.redis.getValue(sid);
        if (!raw) return null;
        try {
            return JSON.parse(raw) as StoredSession;
        } catch {
            return null;
        }
    }

    async compareTokens(rawToken: string, storedTokenHash: string) {
        const incomingTokenHashBuf = Buffer.from(createHash("sha256").update(rawToken).digest("base64")); 
        const storedTokenBuf = Buffer.from(storedTokenHash);
       
        return timingSafeEqual(incomingTokenHashBuf, storedTokenBuf); 
    }
}
