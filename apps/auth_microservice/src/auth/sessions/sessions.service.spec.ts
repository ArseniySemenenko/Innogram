import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SessionsService } from './sessions.service.js';
import { createHash } from 'node:crypto';
import { randomUUID } from 'node:crypto';

// Mock dependencies
vi.mock('../tokens/tokens.service.js', () => ({
  TokensService: vi.fn(),
}));

vi.mock('../../redis/redis.service.js', () => ({
  RedisService: vi.fn(),
}));

// Mock crypto's randomUUID to make tests deterministic
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return {
    ...actual,
    randomUUID: vi.fn(),
  };
});

describe('SessionsService', () => {
  let sessionsService: SessionsService;
  let tokensService: { generateTokens: ReturnType<typeof vi.fn> };
  let redisService: { setValue: ReturnType<typeof vi.fn> };

  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();

    // Reset env
    process.env = { ...originalEnv };
    process.env.JWT_REFRESH_TTL = '3600';

    tokensService = {
      generateTokens: vi.fn(),
    };

    redisService = {
      setValue: vi.fn(),
    };

    sessionsService = new SessionsService(
      tokensService as any,
      redisService as any,
    );
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('constructor / refreshTtl', () => {
    it('should read JWT_REFRESH_TTL from env', () => {
      process.env.JWT_REFRESH_TTL = '7200';
      const service = new SessionsService(
        tokensService as any,
        redisService as any,
      );
      // Access private field via bracket notation
      expect((service as any).refreshTtl).toBe(7200);
    });

    it('should coerce JWT_REFRESH_TTL to a number', () => {
      process.env.JWT_REFRESH_TTL = '1800';
      const service = new SessionsService(
        tokensService as any,
        redisService as any,
      );
      expect((service as any).refreshTtl).toBe(1800);
      expect(typeof (service as any).refreshTtl).toBe('number');
    });
  });

  describe('createSession', () => {
    const userId = 'user-123';
    const email = 'test@example.com';
    const sid = 'test-sid-uuid';
    const accessToken = 'access-token-abc';
    const refreshToken = 'refresh-token-xyz';

    let expectedHash: string;

    beforeEach(() => {
      (randomUUID as ReturnType<typeof vi.fn>).mockReturnValue(sid);
      tokensService.generateTokens.mockResolvedValue({
        accessToken,
        refreshToken,
      });
      redisService.setValue.mockResolvedValue(undefined);
      expectedHash = createHash('sha256').update(refreshToken).digest('base64');
    });

    it('should generate tokens with correct arguments', async () => {
      await sessionsService.createSession(userId, email);

      expect(tokensService.generateTokens).toHaveBeenCalledOnce();
      expect(tokensService.generateTokens).toHaveBeenCalledWith(
        userId,
        email,
        sid,
      );
    });

    it('should return accessToken and refreshToken', async () => {
      const result = await sessionsService.createSession(userId, email);

      expect(result).toEqual({ accessToken, refreshToken });
    });

    it('should hash the refresh token with sha256 + base64', async () => {
      await sessionsService.createSession(userId, email);

      const [storedSid, storedJson] = redisService.setValue.mock.calls[0];
      const stored = JSON.parse(storedJson);

      expect(stored.refreshTokenHash).toBe(expectedHash);
      expect(stored.refreshTokenHash).not.toBe(refreshToken);
    });

    it('should store session in redis with sid as key', async () => {
      await sessionsService.createSession(userId, email);

      expect(redisService.setValue).toHaveBeenCalledOnce();
      const [key, , ttl] = redisService.setValue.mock.calls[0];

      expect(key).toBe(sid);
      expect(ttl).toBe(3600);
    });

    it('should store correct session payload', async () => {
      const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1700000000000);

      await sessionsService.createSession(userId, email);

      const [, storedJson] = redisService.setValue.mock.calls[0];
      const stored = JSON.parse(storedJson);

      expect(stored).toEqual({
        userId,
        refreshTokenHash: expectedHash,
        createdAt: '1700000000000',
        updatedAt: '1700000000000',
      });

      nowSpy.mockRestore();
    });

    it('should set createdAt and updatedAt to the same timestamp', async () => {
      await sessionsService.createSession(userId, email);

      const [, storedJson] = redisService.setValue.mock.calls[0];
      const stored = JSON.parse(storedJson);

      expect(stored.createdAt).toBe(stored.updatedAt);
    });

    it('should propagate errors from generateTokens', async () => {
      tokensService.generateTokens.mockRejectedValue(new Error('token error'));

      await expect(
        sessionsService.createSession(userId, email),
      ).rejects.toThrow('token error');

      expect(redisService.setValue).not.toHaveBeenCalled();
    });

    it('should propagate errors from redis.setValue', async () => {
      redisService.setValue.mockRejectedValue(new Error('redis error'));

      await expect(
        sessionsService.createSession(userId, email),
      ).rejects.toThrow('redis error');
    });

    it('should pass TTL from env to redis.setValue', async () => {
      process.env.JWT_REFRESH_TTL = '900';
      const service = new SessionsService(
        tokensService as any,
        redisService as any,
      );

      await service.createSession(userId, email);

      const [, , ttl] = redisService.setValue.mock.calls[0];
      expect(ttl).toBe(900);
    });
  });
});