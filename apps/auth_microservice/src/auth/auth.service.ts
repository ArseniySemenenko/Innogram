import { Injectable, UnauthorizedException } from '@nestjs/common';
import { LoginDto } from './dto/login.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import * as bcrypt from "bcrypt";
import { TokensDto } from './dto/tokens.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { UsersService } from '../users/users.service.js';
import { SessionsService } from './sessions/sessions.service.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';

@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly users: UsersService,
        private readonly sessions: SessionsService,
    ){}
    
    async login(dto: LoginDto): Promise<TokensDto>{
        const email = dto.email.toLowerCase().trim();
        const password = dto.password;
        
        const user = await this.prisma.user.findUnique({
            where: { email },
            select: {
                id: true,
                passwordHash: true,
            }
        });

        if (!user || !user.passwordHash) {
            throw new UnauthorizedException();
        }
        
        if (await bcrypt.compare(password, user.passwordHash)) {
            const { accessToken, refreshToken} = await this.sessions.createSession(user.id, email);
            return { accessToken, refreshToken };            
        }
        else throw new UnauthorizedException();
    } 

    async signup(dto: CreateUserDto) {
        const newUser = await this.users.create(dto);
        const { accessToken, refreshToken} = await this.sessions.createSession(newUser.id, newUser.email);
        return { accessToken, refreshToken };  
    }

    async logout(dto: RefreshTokensDto) {
        return this.sessions.removeSession(dto);
    }

    async refreshTokens(dto: RefreshTokensDto) {
        return this.sessions.refreshSession(dto);
    }
}
