import { Injectable } from '@nestjs/common';
import { GoogleUserDto } from '../dto/google-user.dto.js';
import { TokensDto } from '../dto/tokens.dto.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { Profile } from "passport-google-oauth20";
import { UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class OauthGoogleService {
    constructor(
        private readonly sessions: SessionsService,
        private readonly prisma: PrismaService,
    ){}
    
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
