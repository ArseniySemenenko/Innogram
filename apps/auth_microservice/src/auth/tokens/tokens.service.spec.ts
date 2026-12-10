import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokensService } from './tokens.service.js';

describe('TokensService', () => {
    let service: TokensService;
    let jwtService: {
        signAsync: ReturnType<typeof vi.fn>;
        verifyAsync: ReturnType<typeof vi.fn>;
    };

    const mockAccessSecret = 'test-access-secret';
    const mockRefreshSecret = 'test-refresh-secret';
    const mockAccessTtl = 900;
    const mockRefreshTtl = 300000;

    beforeEach(async () => {
        process.env.JWT_ACCESS_SECRET = mockAccessSecret;
        process.env.JWT_REFRESH_SECRET = mockRefreshSecret;
        process.env.JWT_ACCESS_TTL = String(mockAccessTtl);
        process.env.JWT_REFRESH_TTL = String(mockRefreshTtl);

        jwtService = {
            signAsync: vi.fn(),
            verifyAsync: vi.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TokensService,
                { provide: JwtService, useValue: jwtService },
            ],
        }).compile();

        service = module.get<TokensService>(TokensService);

        vi.clearAllMocks();
    });

    afterEach(() => {
        delete process.env.JWT_ACCESS_SECRET;
        delete process.env.JWT_REFRESH_SECRET;
        delete process.env.JWT_ACCESS_TTL;
        delete process.env.JWT_REFRESH_TTL;
    });

    describe('generateTokens', () => {
        it('should generate access and refresh tokens with correct payloads and options', async () => {
            jwtService.signAsync
                .mockResolvedValueOnce('mock-access-token')
                .mockResolvedValueOnce('mock-refresh-token');

            const result = await service.generateTokens(
                'user-123',
                'test@example.com',
            );

            expect(result).toEqual({
                accessToken: 'mock-access-token',
                refreshToken: 'mock-refresh-token',
            });

            expect(jwtService.signAsync).toHaveBeenCalledTimes(2);
            expect(jwtService.signAsync).toHaveBeenNthCalledWith(
                1,
                {
                    sub: 'user-123',
                    email: 'test@example.com',
                    type: 'access',
                },
                {
                    secret: mockAccessSecret,
                    expiresIn: mockAccessTtl,
                },
            );
            expect(jwtService.signAsync).toHaveBeenNthCalledWith(
                2,
                {
                    sub: 'user-123',
                    email: 'test@example.com',
                    type: 'refresh',
                },
                {
                    secret: mockRefreshSecret,
                    expiresIn: mockRefreshTtl,
                },
            );
        });

        it('should propagate error if signAsync fails', async () => {
            const signError = new Error('Signing failed');
            jwtService.signAsync.mockRejectedValueOnce(signError);

            await expect(
                service.generateTokens('user-123', 'test@example.com'),
            ).rejects.toThrow(signError);
        });
    });

    describe('verifyAccessToken', () => {
        it('should return payload when access token is valid', async () => {
            const mockPayload = {
                sub: 'user-123',
                email: 'test@example.com',
                type: 'access' as const,
            };
            jwtService.verifyAsync.mockResolvedValueOnce(mockPayload);

            const result = await service.verifyAccessToken('valid-access-token');

            expect(result).toEqual(mockPayload);
            expect(jwtService.verifyAsync).toHaveBeenCalledWith(
                'valid-access-token',
                { secret: mockAccessSecret },
            );
        });

        it('should throw UnauthorizedException when token type is not "access"', async () => {
            jwtService.verifyAsync.mockResolvedValueOnce({
                sub: 'user-123',
                email: 'test@example.com',
                type: 'refresh',
            });

            await expect(
                service.verifyAccessToken('refresh-token-passed-as-access'),
            ).rejects.toThrow(
                new UnauthorizedException('Invalid or expired token'),
            );
        });

        it('should throw UnauthorizedException when jwtService.verifyAsync rejects', async () => {
            jwtService.verifyAsync.mockRejectedValueOnce(
                new Error('jwt expired'),
            );

            await expect(
                service.verifyAccessToken('expired-token'),
            ).rejects.toThrow(
                new UnauthorizedException('Invalid or expired token'),
            );
        });
    });

    describe('verifyRefreshToken', () => {
        it('should return payload when refresh token is valid', async () => {
            const mockPayload = {
                sub: 'user-123',
                email: 'test@example.com',
                type: 'refresh' as const,
            };
            jwtService.verifyAsync.mockResolvedValueOnce(mockPayload);

            const result = await service.verifyRefreshToken(
                'valid-refresh-token',
            );

            expect(result).toEqual(mockPayload);
            expect(jwtService.verifyAsync).toHaveBeenCalledWith(
                'valid-refresh-token',
                { secret: mockRefreshSecret },
            );
        });

        it('should throw UnauthorizedException when token type is not "refresh"', async () => {
            jwtService.verifyAsync.mockResolvedValueOnce({
                sub: 'user-123',
                email: 'test@example.com',
                type: 'access',
            });

            await expect(
                service.verifyRefreshToken('access-token-passed-as-refresh'),
            ).rejects.toThrow(
                new UnauthorizedException('Invalid or expired token'),
            );
        });

        it('should throw UnauthorizedException when jwtService.verifyAsync rejects', async () => {
            jwtService.verifyAsync.mockRejectedValueOnce(
                new Error('invalid signature'),
            );

            await expect(
                service.verifyRefreshToken('invalid-token'),
            ).rejects.toThrow(
                new UnauthorizedException('Invalid or expired token'),
            );
        });
    });
});
