import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { SessionsService } from './sessions.service.js';
import { TokensService } from '../tokens/tokens.service.js';
import { RedisService } from '../../redis/redis.service.js';

vi.mock('bcrypt', () => ({
  hash: vi.fn(),
}));

vi.mock('node:crypto', () => ({
  randomUUID: vi.fn(),
}));

describe('SessionsService', () => {
  let service: SessionsService;
  let tokens: TokensService;
  let redis: RedisService;

  const mockTokensService = {
    generateTokens: vi.fn(),
  };

  const mockRedisService = {
    setValue: vi.fn(),
  };

  const originalEnv = process.env;

  beforeEach(async () => {
    process.env = { ...originalEnv, JWT_REFRESH_TTL: '604800' };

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
      ],
    }).compile();

    service = module.get<SessionsService>(SessionsService);
    tokens = module.get<TokensService>(TokensService);
    redis = module.get<RedisService>(RedisService);
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createSession', () => {
    const userId = 'user-uuid-123';
    const email = 'shelby123@mail.com';
    const mockSid = '11111111-2222-3333-4444-555555555555';
    const mockTokens = {
      accessToken: 'mock-access-token',
      refreshToken: 'mock-refresh-token',
    };

    it('should generate tokens, hash refresh token, store session in Redis under sid, and return tokens', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValue(mockTokens);
      vi.mocked(bcrypt.hash).mockResolvedValue('hashed-refresh-token' as never);
      mockRedisService.setValue.mockResolvedValue(undefined);

      const result = await service.createSession(userId, email);

      expect(randomUUID).toHaveBeenCalledTimes(1);
      expect(tokens.generateTokens).toHaveBeenCalledWith(userId, email, mockSid);
      expect(bcrypt.hash).toHaveBeenCalledWith('mock-refresh-token', 10);

      expect(redis.setValue).toHaveBeenCalledTimes(1);
      expect(redis.setValue).toHaveBeenCalledWith(
        mockSid,
        JSON.stringify({
          userId,
          refreshTokenHash: 'hashed-refresh-token',
          createdAt: '1700000000000',
          updatedAt: '1700000000000',
        }),
        604800,
      );

      expect(result).toEqual(mockTokens);
    });

    it('should propagate error if token generation fails and not write to Redis', async () => {
      const tokenError = new Error('JWT signing failed');
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockRejectedValue(tokenError);

      await expect(service.createSession(userId, email)).rejects.toThrow(tokenError);
      expect(bcrypt.hash).not.toHaveBeenCalled();
      expect(redis.setValue).not.toHaveBeenCalled();
    });

    it('should propagate error if Redis fails to save session', async () => {
      const redisError = new Error('Redis connection refused');
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValue(mockTokens);
      vi.mocked(bcrypt.hash).mockResolvedValue('hashed-refresh-token' as never);
      mockRedisService.setValue.mockRejectedValue(redisError);

      await expect(service.createSession(userId, email)).rejects.toThrow(redisError);
    });
  });
});