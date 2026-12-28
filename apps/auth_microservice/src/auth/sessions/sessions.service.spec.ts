import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { SessionsService, type StoredSession } from './sessions.service.js';
import { TokensService } from '../tokens/tokens.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { jwtConfig } from '../config/jwt.config.js';

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return {
    ...actual,
    randomUUID: vi.fn(),
  };
});

function createRedisMock() {
  const store = new Map<string, string>();

  return {
    store,
    setValue: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
      return 'OK';
    }),
    getValue: vi.fn(async (key: string) => store.get(key) ?? null),
    compareAndSet: vi.fn(
      async (key: string, expectedValue: string, newValue: string) => {
        if (store.get(key) !== expectedValue) {
          return false;
        }

        store.set(key, newValue);
        return 'OK';
      },
    ),
    compareAndDelete: vi.fn(
      async (key: string, expectedValue: string) => {
        if (store.get(key) !== expectedValue) {
          return false;
        }

        store.delete(key);
        return 1;
      },
    ),
  };
}

describe('SessionsService', () => {
  let service: SessionsService;
  let mockRedisService: ReturnType<typeof createRedisMock>;

  const mockTokensService = {
    generateTokens: vi.fn(),
    verifyRefreshToken: vi.fn(),
  };

  const mockJwtConfig = {
    accessSecret: 'test-access-secret-32-chars-long!!',
    refreshSecret: 'test-refresh-secret-32-chars-long!',
    accessTtl: 900,
    refreshTtl: 604800,
  };

  const userId = 'user-uuid-123';
  const email = 'shelby123@mail.com';
  const mockSid = '11111111-2222-3333-4444-555555555555';

  const initialTokens = {
    accessToken: 'initial-access-token',
    refreshToken: 'initial-refresh-token',
  };

  const rotatedTokens = {
    accessToken: 'rotated-access-token',
    refreshToken: 'rotated-refresh-token',
  };

  const nextRotatedTokens = {
    accessToken: 'next-access-token',
    refreshToken: 'next-refresh-token',
  };

  const refreshPayload = {
    sub: userId,
    email,
    type: 'refresh' as const,
    sid: mockSid,
  };

  const hashToken = (token: string) =>
    createHash('sha256').update(token).digest('base64');

  beforeEach(async () => {
    mockTokensService.generateTokens.mockReset();
    mockTokensService.verifyRefreshToken.mockReset();
    mockRedisService = createRedisMock();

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
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createSession', () => {
    it('should generate tokens, hash refresh token with sha256 base64, store session in Redis, and return tokens', async () => {
      const expectedHash = hashToken(initialTokens.refreshToken);

      vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValue(initialTokens);

      const result = await service.createSession(userId, email);

      expect(randomUUID).toHaveBeenCalledTimes(1);
      expect(mockTokensService.generateTokens).toHaveBeenCalledWith(
        userId,
        email,
        mockSid,
      );
      expect(mockRedisService.setValue).toHaveBeenCalledTimes(1);
      expect(mockRedisService.setValue).toHaveBeenCalledWith(
        mockSid,
        JSON.stringify({
          userId,
          refreshTokenHash: expectedHash,
          createdAt: '1700000000000',
          updatedAt: '1700000000000',
        }),
        mockJwtConfig.refreshTtl,
      );
      expect(result).toEqual(initialTokens);
    });

    it('should propagate error if token generation fails and not write to Redis', async () => {
      const tokenError = new Error('JWT signing failed');

      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockRejectedValue(tokenError);

      await expect(service.createSession(userId, email)).rejects.toThrow(
        tokenError,
      );
      expect(mockRedisService.setValue).not.toHaveBeenCalled();
    });

    it('should propagate error if Redis fails to save session', async () => {
      const redisError = new Error('Redis connection refused');

      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValue(initialTokens);
      mockRedisService.setValue.mockRejectedValueOnce(redisError);

      await expect(service.createSession(userId, email)).rejects.toThrow(
        redisError,
      );
    });
  });

  describe('refreshSession', () => {
    it('should rotate session and return new tokens on valid refresh token', async () => {
      const dateNowSpy = vi
        .spyOn(Date, 'now')
        .mockReturnValue(1700000000000);

      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValueOnce(initialTokens);

      await service.createSession(userId, email);

      const rawBefore = mockRedisService.store.get(mockSid);
      if (!rawBefore) throw new Error('Session was not created');

      mockTokensService.verifyRefreshToken.mockResolvedValue(refreshPayload);
      mockTokensService.generateTokens.mockResolvedValueOnce(rotatedTokens);
      dateNowSpy.mockReturnValue(1700000005000);

      const result = await service.refreshSession({
        refreshToken: initialTokens.refreshToken,
      });

      const expectedSession: StoredSession = {
        userId,
        refreshTokenHash: hashToken(rotatedTokens.refreshToken),
        createdAt: '1700000000000',
        updatedAt: '1700000005000',
      };

      expect(mockTokensService.verifyRefreshToken).toHaveBeenCalledWith(
        initialTokens.refreshToken,
      );
      expect(mockTokensService.generateTokens).toHaveBeenLastCalledWith(
        userId,
        email,
        mockSid,
      );
      expect(mockRedisService.compareAndSet).toHaveBeenCalledWith(
        mockSid,
        rawBefore,
        JSON.stringify(expectedSession),
        mockJwtConfig.refreshTtl,
      );
      expect(mockRedisService.setValue).toHaveBeenCalledTimes(1);
      expect(result).toEqual(rotatedTokens);
    });

    it('should reject reusing an old refresh token after rotation and allow the new token', async () => {
      const dateNowSpy = vi
        .spyOn(Date, 'now')
        .mockReturnValue(1700000000000);

      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValueOnce(initialTokens);

      await service.createSession(userId, email);

      mockTokensService.verifyRefreshToken.mockResolvedValue(refreshPayload);
      mockTokensService.generateTokens.mockResolvedValueOnce(rotatedTokens);
      dateNowSpy.mockReturnValue(1700000005000);

      await service.refreshSession({
        refreshToken: initialTokens.refreshToken,
      });

      const storedAfterRotation = mockRedisService.store.get(mockSid);
      if (!storedAfterRotation) throw new Error('Session was not rotated');

      const generateCallsAfterRotation =
        mockTokensService.generateTokens.mock.calls.length;

      mockTokensService.generateTokens.mockResolvedValueOnce(
        nextRotatedTokens,
      );

      await expect(
        service.refreshSession({
          refreshToken: initialTokens.refreshToken,
        }),
      ).rejects.toThrow(new UnauthorizedException('Invalid token'));

      expect(mockTokensService.generateTokens).toHaveBeenCalledTimes(
        generateCallsAfterRotation,
      );
      expect(mockRedisService.store.get(mockSid)).toBe(storedAfterRotation);
      expect(mockRedisService.compareAndSet).toHaveBeenCalledTimes(1);

      const result = await service.refreshSession({
        refreshToken: rotatedTokens.refreshToken,
      });

      expect(result).toEqual(nextRotatedTokens);
      expect(mockRedisService.compareAndSet).toHaveBeenCalledTimes(2);
    });

    it('should allow only one of two concurrent rotations with the same token', async () => {
      const dateNowSpy = vi
        .spyOn(Date, 'now')
        .mockReturnValue(1700000000000);

      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValueOnce(initialTokens);

      await service.createSession(userId, email);

      const rawBefore = mockRedisService.store.get(mockSid);
      if (!rawBefore) throw new Error('Session was not created');

      const firstRotation = {
        accessToken: 'first-rotation-access-token',
        refreshToken: 'first-rotation-refresh-token',
      };

      const secondRotation = {
        accessToken: 'second-rotation-access-token',
        refreshToken: 'second-rotation-refresh-token',
      };

      mockTokensService.verifyRefreshToken.mockResolvedValue(refreshPayload);
      mockTokensService.generateTokens
        .mockResolvedValueOnce(firstRotation)
        .mockResolvedValueOnce(secondRotation);

      // Both requests read the same old snapshot before either updates Redis.
      mockRedisService.getValue.mockResolvedValue(rawBefore);
      dateNowSpy.mockReturnValue(1700000005000);

      const results = await Promise.allSettled([
        service.refreshSession({
          refreshToken: initialTokens.refreshToken,
        }),
        service.refreshSession({
          refreshToken: initialTokens.refreshToken,
        }),
      ]);

      const fulfilled = results.filter(
        (result): result is PromiseFulfilledResult<typeof firstRotation> =>
          result.status === 'fulfilled',
      );
      const rejected = results.filter(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected',
      );

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]?.reason).toBeInstanceOf(UnauthorizedException);

      const winner = fulfilled[0]?.value;
      const storedSession = JSON.parse(
        mockRedisService.store.get(mockSid) ?? '{}',
      ) as StoredSession;

      expect(storedSession.refreshTokenHash).toBe(
        hashToken(winner?.refreshToken ?? ''),
      );
      expect(storedSession.refreshTokenHash).not.toBe(
        hashToken(initialTokens.refreshToken),
      );
      expect(mockRedisService.compareAndSet).toHaveBeenCalledTimes(2);
      expect(mockTokensService.generateTokens).toHaveBeenCalledTimes(3);
    });
  });

  describe('removeSession', () => {
    it('should remove session on logout with valid refresh token', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValueOnce(initialTokens);

      await service.createSession(userId, email);

      const rawBefore = mockRedisService.store.get(mockSid);
      if (!rawBefore) throw new Error('Session was not created');

      mockTokensService.verifyRefreshToken.mockResolvedValue(refreshPayload);

      const result = await service.removeSession({
        refreshToken: initialTokens.refreshToken,
      });

      expect(result).toBe(1);
      expect(mockRedisService.compareAndDelete).toHaveBeenCalledWith(
        mockSid,
        rawBefore,
      );
      expect(mockRedisService.store.has(mockSid)).toBe(false);
      expect(mockRedisService.compareAndSet).not.toHaveBeenCalled();
    });

    it('should reject refresh after logout', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
      vi.mocked(randomUUID).mockReturnValue(mockSid);
      mockTokensService.generateTokens.mockResolvedValueOnce(initialTokens);

      await service.createSession(userId, email);

      mockTokensService.verifyRefreshToken.mockResolvedValue(refreshPayload);

      await service.removeSession({
        refreshToken: initialTokens.refreshToken,
      });

      mockTokensService.generateTokens.mockClear();

      await expect(
        service.refreshSession({
          refreshToken: initialTokens.refreshToken,
        }),
      ).rejects.toThrow(new UnauthorizedException('Invalid token'));

      expect(mockTokensService.generateTokens).not.toHaveBeenCalled();
      expect(mockRedisService.compareAndSet).not.toHaveBeenCalled();
    });
  });

  describe('compareTokens', () => {
    it('should compare token hashes synchronously', () => {
      expect(
        service.compareTokens(
          initialTokens.refreshToken,
          hashToken(initialTokens.refreshToken),
        ),
      ).toBe(true);

      expect(
        service.compareTokens(
          'wrong-token',
          hashToken(initialTokens.refreshToken),
        ),
      ).toBe(false);

      expect(
        service.compareTokens(initialTokens.refreshToken, 'short'),
      ).toBe(false);
    });
  });
});