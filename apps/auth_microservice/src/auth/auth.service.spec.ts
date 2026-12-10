import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TokensService } from './tokens/tokens.service.js';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';

vi.mock('bcrypt', () => ({
    compare: vi.fn(),
}));

describe('AuthService', () => {
    let service: AuthService;
    let prisma: { user: { findUnique: ReturnType<typeof vi.fn> } };
    let tokensService: { generateTokens: ReturnType<typeof vi.fn> };
    let usersService: { create: ReturnType<typeof vi.fn> };

    const mockDto: LoginDto = {
        email: 'test@example.com',
        password: 'plainPassword123',
    };

    const mockTokens = {
        accessToken: 'mock-access-token',
        refreshToken: 'mock-refresh-token',
    };

    const mockUserId = 'user-uuid-123';
    const mockPasswordHash = '$2b$10$hashedPasswordString';

    beforeEach(async () => {
        prisma = {
            user: {
                findUnique: vi.fn(),
            },
        };

        tokensService = {
            generateTokens: vi.fn(),
        };

        usersService = {
            create: vi.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthService,
                { provide: PrismaService, useValue: prisma },
                { provide: TokensService, useValue: tokensService },
                { provide: UsersService, useValue: usersService },
            ],
        }).compile();

        service = module.get<AuthService>(AuthService);

        vi.clearAllMocks();
    });

    describe('login', () => {
        it('should return access and refresh tokens when user exists and password is correct', async () => {
            prisma.user.findUnique.mockResolvedValue({
                id: mockUserId,
                passwordHash: mockPasswordHash,
            });
            vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
            tokensService.generateTokens.mockResolvedValue(mockTokens);

            const result = await service.login(mockDto);

            expect(result).toEqual(mockTokens);
            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: mockDto.email },
                select: { id: true, passwordHash: true },
            });
            expect(bcrypt.compare).toHaveBeenCalledWith(
                mockDto.password,
                mockPasswordHash,
            );
            expect(tokensService.generateTokens).toHaveBeenCalledWith(
                mockUserId,
                mockDto.email,
            );
        });

        it('should normalize email before querying prisma and generating tokens', async () => {
            prisma.user.findUnique.mockResolvedValue({
                id: mockUserId,
                passwordHash: mockPasswordHash,
            });
            vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
            tokensService.generateTokens.mockResolvedValue(mockTokens);

            const result = await service.login({
                email: '  Test@Example.COM  ',
                password: mockDto.password,
            });

            expect(result).toEqual(mockTokens);
            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: 'test@example.com' },
                select: { id: true, passwordHash: true },
            });
            expect(tokensService.generateTokens).toHaveBeenCalledWith(
                mockUserId,
                'test@example.com',
            );
        });

        it('should throw UnauthorizedException when user is not found', async () => {
            prisma.user.findUnique.mockResolvedValue(null);

            await expect(service.login(mockDto)).rejects.toThrow(
                UnauthorizedException,
            );

            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: mockDto.email },
                select: { id: true, passwordHash: true },
            });
            expect(bcrypt.compare).not.toHaveBeenCalled();
            expect(tokensService.generateTokens).not.toHaveBeenCalled();
        });

        it('should throw UnauthorizedException when password is wrong', async () => {
            prisma.user.findUnique.mockResolvedValue({
                id: mockUserId,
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
            expect(tokensService.generateTokens).not.toHaveBeenCalled();
        });

        it('should propagate the error when prisma.user.findUnique fails', async () => {
            const dbError = new Error('DB connection error');
            prisma.user.findUnique.mockRejectedValue(dbError);

            await expect(service.login(mockDto)).rejects.toThrow(dbError);
            expect(bcrypt.compare).not.toHaveBeenCalled();
            expect(tokensService.generateTokens).not.toHaveBeenCalled();
        });

        it('should throw 401 Unauthorized when user was saved with mixed-case email and logs in with the same spelling', async () => {
            const usersStorage = new Map<
                string,
                { id: string; email: string; passwordHash: string }
            >();
            usersStorage.set('Mixed.Case@Example.COM', {
                id: mockUserId,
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
                select: { id: true, passwordHash: true },
            });
            expect(bcrypt.compare).not.toHaveBeenCalled();
            expect(tokensService.generateTokens).not.toHaveBeenCalled();
        });
    });

    describe('signup', () => {
        const createUserDto = {
            email: 'new@example.com',
            password: 'plainPassword123',
        } as CreateUserDto;

        it('should create user and return generated tokens', async () => {
            const createdUser = {
                id: mockUserId,
                email: createUserDto.email,
            };
            usersService.create.mockResolvedValue(createdUser);
            tokensService.generateTokens.mockResolvedValue(mockTokens);

            const result = await service.signup(createUserDto);

            expect(result).toEqual(mockTokens);
            expect(usersService.create).toHaveBeenCalledWith(createUserDto);
            expect(tokensService.generateTokens).toHaveBeenCalledWith(
                createdUser.id,
                createdUser.email,
            );
        });

        it('should propagate error if usersService.create fails', async () => {
            const createError = new Error('User already exists');
            usersService.create.mockRejectedValue(createError);

            await expect(service.signup(createUserDto)).rejects.toThrow(
                createError,
            );
            expect(tokensService.generateTokens).not.toHaveBeenCalled();
        });

        it('should propagate error if tokensService.generateTokens fails', async () => {
            const createdUser = {
                id: mockUserId,
                email: createUserDto.email,
            };
            const tokenError = new Error('Token generation failed');

            usersService.create.mockResolvedValue(createdUser);
            tokensService.generateTokens.mockRejectedValue(tokenError);

            await expect(service.signup(createUserDto)).rejects.toThrow(
                tokenError,
            );
        });
    });
});
