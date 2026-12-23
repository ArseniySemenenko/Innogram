import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { SessionsService, StoredSession } from './sessions.service.js';
import { TokensService } from '../tokens/tokens.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { jwtConfig } from '../config/jwt.config.js';
import { RefreshTokensDto } from '../dto/refresh-tokens.dto.js';

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return {
    ...actual,
    randomUUID: vi.fn(),
  };
});

describe('SessionsService', () => {
  let service: SessionsService;
  let tokens: TokensService;
  let redis: RedisService;

  const mockTokensService = {
    generateTokens: vi.fn(),
    verifyAccessToken: vi.fn(),
    verifyRefreshToken: vi.fn(),
  };

  const mockRedisService = {
    setValue: vi.fn(),
    getValue: vi.fn(),
    deleteValue: vi.fn(),
  };

  const mockJwtConfig = {
    accessSecret: 'test-access-secret-32-chars-long!!',
    refreshSecret: 'test-refresh-secret-32-chars-long!',
    accessTtl: 900,
    refreshTtl: 604800,
  };

  const hashToken = (token: string) =>
    createHash('sha256').update(token).digest('base64');

  const userId = 'user-uuid-123';
  const email = 'shelby123@mail.com';
  const mockSid = '11111111-2222-3333-4444-555555555555';
  const mockTokens = {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  };

  const mockStoredSession: StoredSession = {
    userId,
    refreshTokenHash: hashToken(mockTokens.refreshToken),
    createdAt: '1700000000000',
    updatedAt: '1700000000000',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionsService,
        {
          provide: TokensService,
          useValue: mockTokensService,
        },
        {
          provide: RedisService,
          useValue: mockRedisService,
        },
        {
          provide: jwtConfig.KEY,
          useValue: mockJwtConfig,
        },
      ],
    }).compile();

    service = module.get<SessionsService>(SessionsService);
    tokens = module.get<TokensService>(TokensService);
    redis = module.get<RedisService>(RedisService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validateSession', () => {
    it('should return userId and email when access token and session are valid', async () => {
      mockTokensService.verifyAccessToken.mockResolvedValue({
        sub: userId,
        email,
        type: 'access',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(JSON.stringify(mockStoredSession));

      const result = await service.validateSession('valid-access-token');

      expect(tokens.verifyAccessToken).toHaveBeenCalledWith('valid-access-token');
      expect(redis.getValue).toHaveBeenCalledWith(mockSid);
      expect(result).toEqual({ userId, email });
    });

    it('should throw UnauthorizedException when session does not exist in Redis', async () => {
      mockTokensService.verifyAccessToken.mockResolvedValue({
        sub: userId,
        email,
        type: 'access',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(null);

      await expect(service.validateSession('valid-access-token')).rejects.toThrow(
        new UnauthorizedException('Invalid access token'),
      );
    });

    it('should throw UnauthorizedException when payload.sub does not match storedSession.userId', async () => {
      mockTokensService.verifyAccessToken.mockResolvedValue({
        sub: 'another-user-id',
        email,
        type: 'access',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(JSON.stringify(mockStoredSession));

      await expect(service.validateSession('valid-access-token')).rejects.toThrow(
        new UnauthorizedException('Invalid access token'),
      );
    });
  });

  describe('createSession', () => {
    it('should generate tokens, hash refresh token with sha256 base64, store session in Redis, and return tokens', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValue(mockTokens);
      mockRedisService.setValue.mockResolvedValue(undefined);

      const result = await service.createSession(userId, email);

      expect(randomUUID).toHaveBeenCalledTimes(1);
      expect(tokens.generateTokens).toHaveBeenCalledWith(userId, email, mockSid);
      expect(redis.setValue).toHaveBeenCalledWith(
        mockSid,
        JSON.stringify(mockStoredSession),
        mockJwtConfig.refreshTtl,
      );
      expect(result).toEqual(mockTokens);
    });

    it('should propagate error if token generation fails and not write to Redis', async () => {
      const tokenError = new Error('JWT signing failed');
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockRejectedValue(tokenError);

      await expect(service.createSession(userId, email)).rejects.toThrow(tokenError);
      expect(redis.setValue).not.toHaveBeenCalled();
    });

    it('should propagate error if Redis fails to save session', async () => {
      const redisError = new Error('Redis connection refused');
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValue(mockTokens);
      mockRedisService.setValue.mockRejectedValue(redisError);

      await expect(service.createSession(userId, email)).rejects.toThrow(redisError);
    });
  });

  describe('refreshSession', () => {
    const dto: RefreshTokensDto = { refreshToken: mockTokens.refreshToken };
    const newTokens = {
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
    };

    it('should rotate tokens, update session in Redis, and return new tokens', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1700000005000);
      mockTokensService.verifyRefreshToken.mockResolvedValue({
        sub: userId,
        email,
        type: 'refresh',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(JSON.stringify(mockStoredSession));
      mockTokensService.generateTokens.mockResolvedValue(newTokens);
      mockRedisService.setValue.mockResolvedValue('OK');

      const result = await service.refreshSession(dto);

      expect(tokens.verifyRefreshToken).toHaveBeenCalledWith(dto.refreshToken);
      expect(tokens.generateTokens).toHaveBeenCalledWith(userId, email, mockSid);
      expect(redis.setValue).toHaveBeenCalledWith(
        mockSid,
        JSON.stringify({
          ...mockStoredSession,
          refreshTokenHash: hashToken(newTokens.refreshToken),
          updatedAt: '1700000005000',
        }),
        mockJwtConfig.refreshTtl,
      );
      expect(result).toEqual(newTokens);
    });

    it('should throw UnauthorizedException when session is missing in Redis', async () => {
      mockTokensService.verifyRefreshToken.mockResolvedValue({
        sub: userId,
        email,
        type: 'refresh',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(null);

      await expect(service.refreshSession(dto)).rejects.toThrow(
        new UnauthorizedException('Invalid token'),
      );
      expect(tokens.generateTokens).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when refresh token hash does not match', async () => {
      mockTokensService.verifyRefreshToken.mockResolvedValue({
        sub: userId,
        email,
        type: 'refresh',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(
        JSON.stringify({
          ...mockStoredSession,
          refreshTokenHash: hashToken('different-refresh-token'),
        }),
      );

      await expect(service.refreshSession(dto)).rejects.toThrow(
        new UnauthorizedException('Invalid token'),
      );
      expect(tokens.generateTokens).not.toHaveBeenCalled();
      expect(redis.setValue).not.toHaveBeenCalled();
    });
  });

  describe('removeSession', () => {
    const dto: RefreshTokensDto = { refreshToken: mockTokens.refreshToken };

    it('should delete session from Redis when refresh token matches', async () => {
      mockTokensService.verifyRefreshToken.mockResolvedValue({
        sub: userId,
        email,
        type: 'refresh',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(JSON.stringify(mockStoredSession));
      mockRedisService.deleteValue.mockResolvedValue(1);

      const result = await service.removeSession(dto);

      expect(redis.deleteValue).toHaveBeenCalledWith(mockSid);
      expect(result).toBe(1);
    });

    it('should throw UnauthorizedException when session is missing in Redis', async () => {
      mockTokensService.verifyRefreshToken.mockResolvedValue({
        sub: userId,
        email,
        type: 'refresh',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(null);

      await expect(service.removeSession(dto)).rejects.toThrow(
        new UnauthorizedException('Invalid token'),
      );
      expect(redis.deleteValue).not.toHaveBeenCalled();
    });

    it('should return UnauthorizedException instance when refresh token hash does not match', async () => {
      mockTokensService.verifyRefreshToken.mockResolvedValue({
        sub: userId,
        email,
        type: 'refresh',
        sid: mockSid,
      });
      mockRedisService.getValue.mockResolvedValue(
        JSON.stringify({
          ...mockStoredSession,
          refreshTokenHash: hashToken('different-refresh-token'),
        }),
      );

      const result = await service.removeSession(dto);

      expect(result).toBeInstanceOf(UnauthorizedException);
      expect(redis.deleteValue).not.toHaveBeenCalled();
    });
  });

  describe('getSession', () => {
    it('should return parsed StoredSession when Redis returns valid JSON', async () => {
      mockRedisService.getValue.mockResolvedValue(JSON.stringify(mockStoredSession));

      const result = await service.getSession(mockSid);

      expect(result).toEqual(mockStoredSession);
    });

    it('should return null when Redis returns null', async () => {
      mockRedisService.getValue.mockResolvedValue(null);

      const result = await service.getSession(mockSid);

      expect(result).toBeNull();
    });

    it('should return null when Redis returns malformed JSON', async () => {
      mockRedisService.getValue.mockResolvedValue('{invalid-json');

      const result = await service.getSession(mockSid);

      expect(result).toBeNull();
    });
  });

  describe('compareTokens', () => {
    it('should return true when raw token hash matches stored hash', async () => {
      const result = await service.compareTokens(
        mockTokens.refreshToken,
        mockStoredSession.refreshTokenHash,
      );

      expect(result).toBe(true);
    });

    it('should return false when raw token hash does not match stored hash', async () => {
      const result = await service.compareTokens(
        'wrong-refresh-token',
        mockStoredSession.refreshTokenHash,
      );

      expect(result).toBe(false);
    });
  });
});