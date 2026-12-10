import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokensDto } from '../dto/tokens.dto.js';

interface JwtPayload{
    sub: string,
    email: string,
    type: "access" | "refresh",
    iat?: number,
    exp?: number,
    sid: string, //redis identificator
};

@Injectable()
export class TokensService {
    private readonly accessSecret = process.env.JWT_ACCESS_SECRET ?? "";
    private readonly refreshSecret = process.env.JWT_REFRESH_SECRET ?? "";
    private readonly accessTtl = Number(process.env.JWT_ACCESS_TTL ?? 900);
    private readonly refreshTtl = Number(process.env.JWT_REFRESH_TTL ?? 300_000);

    constructor(private readonly jwtService: JwtService) { }

    async generateTokens(id: string, email: string , sid: string): Promise<TokensDto>{
        const [accessToken, refreshToken] = await Promise.all([
            this.jwtService.signAsync<JwtPayload>({ sub: id, email: email, type: "access" , sid}, { secret: this.accessSecret, expiresIn: this.accessTtl }),
            this.jwtService.signAsync<JwtPayload>({ sub: id, email: email, type: "refresh", sid }, { secret: this.refreshSecret, expiresIn: this.refreshTtl })
        ]);

        return { accessToken, refreshToken };
    }

    async verifyAccessToken(token: string): Promise<JwtPayload> {
        return this.verifyToken(token, this.accessSecret, "access");
    }

    async verifyRefreshToken(token: string): Promise<JwtPayload> {
        return this.verifyToken(token, this.refreshSecret, "refresh");
    }
    
    private async verifyToken(token: string, secret: string, type: JwtPayload['type']): Promise<JwtPayload>{
        try {
            const payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret: secret });
            if (payload.type !== type) throw new UnauthorizedException("Invalid token type");
            return payload;
        } catch {
            throw new UnauthorizedException("Invalid or expired token");
        }
    }
}
