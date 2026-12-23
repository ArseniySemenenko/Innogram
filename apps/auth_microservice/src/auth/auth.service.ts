import { Injectable, UnauthorizedException } from '@nestjs/common';
import { LoginDto } from './dto/login.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import * as bcrypt from "bcrypt";
import { TokensDto } from './dto/tokens.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { UsersService } from '../users/users.service.js';
import { SessionsService } from './sessions/sessions.service.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import { Profile } from "passport-google-oauth20";
import { GoogleUserDto } from './dto/google-user.dto.js';
import { ValidateAccessTokenDto } from './dto/validate-access-token.dto.js';
import { ValidUserDto } from './dto/valid-user.dto.js';

@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly users: UsersService,
        private readonly sessions: SessionsService,
    ) { }

    async validateSession(dto: ValidateAccessTokenDto): Promise<ValidUserDto>{
        return this.sessions.validateSession(dto.accessToken);
    }
    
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

    async googleLogin(user: GoogleUserDto): Promise<TokensDto> {
        const { accessToken, refreshToken } = await this.sessions.createSession(user.id, user.email);
        return { accessToken, refreshToken };
    }

    async handleOAuth(profile: Profile): Promise<GoogleUserDto> {
        const rawEmail = profile.emails?.[0];
        const email = rawEmail?.value.trim().toLowerCase(); 
        if (!email) throw new UnauthorizedException("Google account has no email");
        if (!rawEmail?.verified) throw new UnauthorizedException("Google account is not verified");

        const providerAccountId = profile.id;
        const name = profile.displayName?.trim() || email.split("@")[0];
        if (!name) throw new UnauthorizedException("Google account must have name");

        //Existing google account
        const existingAccount = await this.prisma.account.findUnique({
            where: {
                providerAccountId_providerName: {
                    providerAccountId,
                    providerName: "google",
                },
            },
            include: { user: true }
        });

        if (existingAccount) {
            return {
                id: existingAccount.userId,
                email: existingAccount.user.email,
                name: existingAccount.user.name,
            }
        };

        const existingUser = await this.prisma.user.findUnique({
            where: { email },
        });

        if (existingUser) {
            await this.prisma.account.create({
                data: {
                    userId: existingUser.id,
                    providerName: "google",
                    providerAccountId,
                },
            });

            return {
                id: existingUser.id,
                email: existingUser.email,
                name: existingUser.name,
            }
        };

        const newUser = await this.prisma.user.create({
            data: {
                name,
                email,
                accounts: {
                    create: {
                        providerName: "google",
                        providerAccountId,
                    },
                },
            },
            select: {
                id: true,
                email: true,
                name: true,
            }
        });

        return newUser;
    }
}
