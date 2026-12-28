import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokensDto } from '../dto/tokens.dto.js';
import { jwtConfig } from '../config/jwt.config.js';
import type { ConfigType } from '@nestjs/config';
import { randomUUID } from 'node:crypto';

interface JwtPayload{
    sub: string,
    email: string,
    type: "access" | "refresh",
    iat?: number,
    exp?: number,
    sid: string, //redis identificator
    jit?: string, //for refresh tokens
};

@Injectable()
export class TokensService {
    constructor(
        private readonly jwtService: JwtService,
        @Inject(jwtConfig.KEY)
        private readonly config: ConfigType<typeof jwtConfig>,
    ) { }

    async generateTokens(id: string, email: string , sid: string): Promise<TokensDto>{
        const [accessToken, refreshToken] = await Promise.all([
            this.jwtService.signAsync<JwtPayload>({ sub: id, email: email, type: "access", sid: sid }, { secret: this.config.accessSecret, expiresIn: this.config.accessTtl }),
            this.jwtService.signAsync<JwtPayload>({ sub: id, email: email, type: "refresh", sid: sid, jit: randomUUID() }, { secret: this.config.refreshSecret, expiresIn: this.config.refreshTtl })
        ]);

        return { accessToken, refreshToken };
    }

    async verifyAccessToken(token: string): Promise<JwtPayload> {
        return this.verifyToken(token, this.config.accessSecret, "access");
    }

    async verifyRefreshToken(token: string): Promise<JwtPayload> {
        return this.verifyToken(token, this.config.refreshSecret, "refresh");
    }
    
    private async verifyToken(token: string, secret: string, type: JwtPayload['type']): Promise<JwtPayload> {
        try {
            const payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret: secret });
            if (payload.type !== type || !payload.sid) throw new UnauthorizedException("Invalid token type");
            return payload;
        } catch {
            throw new UnauthorizedException("Invalid or expired token");
        }
    }
}
