import { Inject, Injectable } from '@nestjs/common';
import { TokensService } from '../tokens/tokens.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { jwtConfig} from '../config/jwt.config.js';
import type { ConfigType } from '@nestjs/config';
import { RefreshTokensDto } from '../dto/refresh-tokens.dto.js';
import { UnauthorizedException } from '@nestjs/common';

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

    private hashToken(token: string) {
        return createHash("sha256").update(token).digest("base64");
    }
    
    async createSession(userId: string, email: string) {
        const now = Date.now().toString();
        const sid = randomUUID();
        const { accessToken, refreshToken } = await this.tokens.generateTokens(userId, email, sid);
        const refreshTokenHash = this.hashToken(refreshToken);
        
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
        const storedSession = await this.getSession(payload.sid);
        if (!storedSession) throw new UnauthorizedException("Invalid token");
        
        if (this.compareTokens(dto.refreshToken, storedSession.session.refreshTokenHash)) {
            const { accessToken, refreshToken } = await this.tokens.generateTokens(storedSession.session.userId, payload.email, payload.sid);

            const newSession: StoredSession = {
                ...storedSession.session,
                refreshTokenHash: this.hashToken(refreshToken),
                updatedAt: Date.now().toString(),
            }

            const result = await this.redis.compareAndSet(payload.sid, storedSession.raw, JSON.stringify(newSession), this.config.refreshTtl);
            if (!result) throw new UnauthorizedException("Invalid token");
            return { accessToken, refreshToken }; //return new tokens to client
        }

        throw new UnauthorizedException("Invalid token");
    }

    async removeSession(dto: RefreshTokensDto) {
        const payload = await this.tokens.verifyRefreshToken(dto.refreshToken);
        const storedSession = await this.getSession(payload.sid);
        if (!storedSession) throw new UnauthorizedException("Invalid token");
        
        if (this.compareTokens(dto.refreshToken, storedSession.session.refreshTokenHash)) {
            const result = await this.redis.compareAndDelete(payload.sid, storedSession.raw);
            if (!result) throw new UnauthorizedException("Invalid token");
            return result;
        }

        throw new UnauthorizedException("Invalid token");
    }

    async getSession(sid: string) {
        const raw = await this.redis.getValue(sid);
        if (!raw) return null;
        try {
            return { session: JSON.parse(raw) as StoredSession  , raw};
        } catch {
            return null;
        }
    }

    compareTokens(rawToken: string, storedTokenHash: string) {
        const incomingTokenHashBuf = Buffer.from(this.hashToken(rawToken)); 
        const storedTokenBuf = Buffer.from(storedTokenHash);

        if (incomingTokenHashBuf.length !== storedTokenBuf.length) return false;
       
        return timingSafeEqual(incomingTokenHashBuf, storedTokenBuf); 
    }
}
