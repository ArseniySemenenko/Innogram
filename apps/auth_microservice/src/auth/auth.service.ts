import { Injectable, UnauthorizedException } from '@nestjs/common';
import { LoginDto } from './dto/login.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import * as bcrypt from "bcrypt";

@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService,
    ){}
    
    async login(dto: LoginDto) {
        const email = dto.email.toLowerCase().trim();
        const password = dto.password;
        
        const user = await this.prisma.user.findUnique({
            where: { email },
            select: {
                passwordHash: true,
            }
        });

        if (!user) {
            throw new UnauthorizedException();
        }
        
        if (await bcrypt.compare(password, user.passwordHash)) return "Authorized";
        else throw new UnauthorizedException();
    } 
}
