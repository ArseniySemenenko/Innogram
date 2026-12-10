import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokensService } from './tokens.service.js';

describe('TokensService', () => {
  let service: TokensService;
  let jwtService: JwtService;

  const mockJwtService = {
    signAsync: vi.fn(),
    verifyAsync: vi.fn(),
  };

  const originalEnv = process.env;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      JWT_ACCESS_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
      JWT_ACCESS_TTL: '900',
      JWT_REFRESH_TTL: '604800',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TokensService,
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
      ],
    }).compile();

    service = module.get<TokensService>(TokensService);
    jwtService = module.get<JwtService>(JwtService);
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('generateTokens', () => {
    const userId = 'user-uuid-123';
    const email = 'shelby123@mail.com';
    const sid = 'session-uuid-456';

    it('should sign access and refresh tokens with correct payloads, secrets, and TTLs', async () => {
      mockJwtService.signAsync
        .mockResolvedValueOnce('signed-access-token')
        .mockResolvedValueOnce('signed-refresh-token');

      const result = await service.generateTokens(userId, email, sid);

      expect(jwtService.signAsync).toHaveBeenCalledTimes(2);
      expect(jwtService.signAsync).toHaveBeenNthCalledWith(
        1,
        { sub: userId, email, type: 'access', sid },
        { secret: 'test-access-secret', expiresIn: 900 },
      );
      expect(jwtService.signAsync).toHaveBeenNthCalledWith(
        2,
        { sub: userId, email, type: 'refresh', sid },
        { secret: 'test-refresh-secret', expiresIn: 604800 },
      );
      expect(result).toEqual({
        accessToken: 'signed-access-token',
        refreshToken: 'signed-refresh-token',
      });
    });

    it('should propagate errors if signing fails', async () => {
      const signError = new Error('Signing failed');
      mockJwtService.signAsync.mockRejectedValueOnce(signError);

      await expect(service.generateTokens(userId, email, sid)).rejects.toThrow(signError);
    });
  });

  describe('verifyAccessToken', () => {
    const validAccessPayload = {
      sub: 'user-uuid-123',
      email: 'shelby123@mail.com',
      type: 'access' as const,
      sid: 'session-uuid-456',
    };

    it('should return payload when access token is valid', async () => {
      mockJwtService.verifyAsync.mockResolvedValue(validAccessPayload);

      const result = await service.verifyAccessToken('valid-access-token');

      expect(jwtService.verifyAsync).toHaveBeenCalledWith('valid-access-token', {
        secret: 'test-access-secret',
      });
      expect(result).toEqual(validAccessPayload);
    });

    it('should throw UnauthorizedException when token type is refresh instead of access', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({
        ...validAccessPayload,
        type: 'refresh',
      });

      await expect(service.verifyAccessToken('refresh-token-passed-as-access')).rejects.toThrow(
        new UnauthorizedException('Invalid or expired token'),
      );
    });

    it('should throw UnauthorizedException when jwtService.verifyAsync rejects', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      await expect(service.verifyAccessToken('expired-token')).rejects.toThrow(
        new UnauthorizedException('Invalid or expired token'),
      );
    });
  });

  describe('verifyRefreshToken', () => {
    const validRefreshPayload = {
      sub: 'user-uuid-123',
      email: 'shelby123@mail.com',
      type: 'refresh' as const,
      sid: 'session-uuid-456',
    };

    it('should return payload when refresh token is valid', async () => {
      mockJwtService.verifyAsync.mockResolvedValue(validRefreshPayload);

      const result = await service.verifyRefreshToken('valid-refresh-token');

      expect(jwtService.verifyAsync).toHaveBeenCalledWith('valid-refresh-token', {
        secret: 'test-refresh-secret',
      });
      expect(result).toEqual(validRefreshPayload);
    });

    it('should throw UnauthorizedException when token type is access instead of refresh', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({
        ...validRefreshPayload,
        type: 'access',
      });

      await expect(service.verifyRefreshToken('access-token-passed-as-refresh')).rejects.toThrow(
        new UnauthorizedException('Invalid or expired token'),
      );
    });

    it('should throw UnauthorizedException when jwtService.verifyAsync rejects', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('invalid signature'));

      await expect(service.verifyRefreshToken('tampered-token')).rejects.toThrow(
        new UnauthorizedException('Invalid or expired token'),
      );
    });
  });
});