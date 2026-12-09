import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto } from './dto/login.dto.js';

// Mock bcrypt to avoid depending on real hashing
vi.mock('bcrypt', () => ({
    compare: vi.fn(),
}));

describe('AuthService', () => {
    let service: AuthService;
    let prisma: { user: { findUnique: ReturnType<typeof vi.fn> } };

    const mockDto: LoginDto = {
        email: 'test@example.com',
        password: 'plainPassword123',
    };

    const mockPasswordHash = '$2b$10$hashedPasswordString';

    beforeEach(async () => {
        prisma = {
            user: {
                findUnique: vi.fn(),
            },
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthService,
                { provide: PrismaService, useValue: prisma },
            ],
        }).compile();

        service = module.get<AuthService>(AuthService);

        vi.clearAllMocks();
    });

    describe('login', () => {
        it('should return "Authorized" when user exists and password is correct', async () => {
            prisma.user.findUnique.mockResolvedValue({
                passwordHash: mockPasswordHash,
            });
            vi.mocked(bcrypt.compare).mockResolvedValue(true as never);

            const result = await service.login(mockDto);

            expect(result).toBe('Authorized');
            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: mockDto.email },
                select: { passwordHash: true },
            });
            expect(bcrypt.compare).toHaveBeenCalledWith(
                mockDto.password,
                mockPasswordHash,
            );
        });

        it('should throw UnauthorizedException when user is not found', async () => {
            prisma.user.findUnique.mockResolvedValue(null);

            await expect(service.login(mockDto)).rejects.toThrow(
                UnauthorizedException,
            );

            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: mockDto.email },
                select: { passwordHash: true },
            });
            // bcrypt.compare must not be called if the user does not exist
            expect(bcrypt.compare).not.toHaveBeenCalled();
        });

        it('should throw UnauthorizedException when password is wrong', async () => {
            prisma.user.findUnique.mockResolvedValue({
                passwordHash: mockPasswordHash,
            });
            vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

            await expect(service.login(mockDto)).rejects.toThrow(
                UnauthorizedException,
            );

            expect(bcrypt.compare).toHaveBeenCalledWith(
                mockDto.password,
                mockPasswordHash,
            );
        });

        it('should propagate the error when prisma.user.findUnique fails', async () => {
            const dbError = new Error('DB connection error');
            prisma.user.findUnique.mockRejectedValue(dbError);

            await expect(service.login(mockDto)).rejects.toThrow(dbError);
            expect(bcrypt.compare).not.toHaveBeenCalled();
        });

        it('should throw 401 Unauthorized when user was saved with mixed-case email and logs in with the same spelling', async () => {
            const usersStorage = new Map<
                string,
                { email: string; passwordHash: string }
            >();
            usersStorage.set('Mixed.Case@Example.COM', {
                email: 'Mixed.Case@Example.COM',
                passwordHash: mockPasswordHash,
            });

            prisma.user.findUnique.mockImplementation(async ({ where }) => {
                return usersStorage.get(where.email) ?? null;
            });
            vi.mocked(bcrypt.compare).mockResolvedValue(true as never);

            await expect(
                service.login({
                    email: 'Mixed.Case@Example.COM',
                    password: mockDto.password,
                }),
            ).rejects.toMatchObject({
                status: 401,
                message: 'Unauthorized',
            });

            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: 'mixed.case@example.com' },
                select: { passwordHash: true },
            });
            expect(bcrypt.compare).not.toHaveBeenCalled();
        });
    });
});
