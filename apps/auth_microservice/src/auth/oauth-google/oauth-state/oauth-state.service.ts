import { Injectable, UnauthorizedException } from '@nestjs/common';
import { RedisService } from '../../../redis/redis.service.js';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';

@Injectable()
export class OauthStateService {
    constructor(
        private readonly redis: RedisService,
    ){}
    
    private readonly COOKIE_NAME = "oauth-state";
    private readonly TTL = 300;

    private hashState(state: string) {
        return createHash("sha256").update(state).digest("base64");
    }

    private createRedisKey(stateHash: string) {
        return `oauth:state:${stateHash}`;
    }

    async createAndBindState(res: Response) {
        const state = randomUUID();
        const stateHash = this.hashState(state);

        await this.redis.setValue(this.createRedisKey(stateHash), stateHash, this.TTL);

        res.cookie(this.COOKIE_NAME, state, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            maxAge: this.TTL * 1000,
            path: '/'
        });

        return state;
    }

    async validateState(req: Request, res: Response) {
        const queryState = typeof req.query?.state === "string" ? req.query.state : null;
        const cookieState = typeof req.cookies?.[this.COOKIE_NAME] === "string" ? req.cookies?.[this.COOKIE_NAME] : null;

        res.clearCookie(this.COOKIE_NAME, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            maxAge: this.TTL * 1000,
            path: '/'
        });

        if (!queryState || !cookieState) throw new UnauthorizedException("No state on req or cookie");

        const queryBuf = Buffer.from(queryState);
        const cookieBuf = Buffer.from(cookieState);
        if (queryBuf.length !== cookieBuf.length || !timingSafeEqual(queryBuf, cookieBuf)) {
            throw new UnauthorizedException('Not equal OAuth state');
        }

        const stateHash = this.hashState(cookieState);
        const stored = await this.redis.getAndDel(this.createRedisKey(stateHash));

        if (!stored) throw new UnauthorizedException("Invalid OAuth state");
    }
    
}
