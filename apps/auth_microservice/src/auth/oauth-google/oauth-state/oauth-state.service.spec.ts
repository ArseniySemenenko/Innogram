import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';

import { OauthStateService } from './oauth-state.service.js';
import { RedisService } from '../../../redis/redis.service.js';

// Builds a minimal Express Response mock with cookie/clearCookie.
function createResponseMock() {
  return {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  } as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };
}

// Builds a minimal Express Request mock with optional query/cookies.
function createRequestMock(
  overrides: Partial<{
    query: Record<string, unknown>;
    cookies: Record<string, unknown>;
  }> = {},
) {
  return {
    query: overrides.query ?? {},
    cookies: overrides.cookies ?? {},
  } as unknown as Request & {
    query: Record<string, unknown>;
    cookies: Record<string, unknown>;
  };
}

describe('OauthStateService', () => {
  let service: OauthStateService;
  let redis: {
    setValue: ReturnType<typeof vi.fn>;
    getAndDel: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    redis = {
      setValue: vi.fn(),
      getAndDel: vi.fn(),
    };
    service = new OauthStateService(redis as unknown as RedisService);
  });

  describe('createAndBindState', () => {
    it('should store the state hash in redis and set the cookie', async () => {
      redis.setValue.mockResolvedValue('OK');
      const res = createResponseMock();

      const state = await service.createAndBindState(res);

      // state is a UUID
      expect(state).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );

      // the same hash is used as both key suffix and value
      const expectedHash = createHash('sha256').update(state).digest('base64');
      expect(redis.setValue).toHaveBeenCalledWith(
        `oauth:state:${expectedHash}`,
        expectedHash,
        300,
      );

      // cookie is set with the raw state and the expected options
      expect(res.cookie).toHaveBeenCalledWith('oauth-state', state, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        maxAge: 300 * 1000,
        path: '/',
      });
    });

    it('should generate a unique state on each call', async () => {
      redis.setValue.mockResolvedValue('OK');
      const res = createResponseMock();

      const first = await service.createAndBindState(res);
      const second = await service.createAndBindState(res);

      expect(first).not.toBe(second);
    });

    it('should propagate errors from redis.setValue and not set the cookie', async () => {
      redis.setValue.mockRejectedValue(new Error('redis down'));
      const res = createResponseMock();

      await expect(service.createAndBindState(res)).rejects.toThrow('redis down');
      expect(res.cookie).not.toHaveBeenCalled();
    });
  });

  describe('validateState', () => {
    it('should pass when query and cookie states match and redis has the hash', async () => {
      const state = randomUUID();
      const expectedHash = createHash('sha256').update(state).digest('base64');
      redis.getAndDel.mockResolvedValue(expectedHash);

      const req = createRequestMock({
        query: { state },
        cookies: { 'oauth-state': state },
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).resolves.toBeUndefined();

      // cookie is always cleared
      expect(res.clearCookie).toHaveBeenCalledWith('oauth-state', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        maxAge: 300 * 1000,
        path: '/',
      });
      expect(redis.getAndDel).toHaveBeenCalledWith(
        `oauth:state:${expectedHash}`,
      );
    });

    it('should throw when query state is missing', async () => {
      const state = randomUUID();
      const req = createRequestMock({
        query: {},
        cookies: { 'oauth-state': state },
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.validateState(req, res)).rejects.toThrow(
        'No state on req or cookie',
      );
      expect(redis.getAndDel).not.toHaveBeenCalled();
    });

    it('should throw when cookie state is missing', async () => {
      const state = randomUUID();
      const req = createRequestMock({
        query: { state },
        cookies: {},
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(redis.getAndDel).not.toHaveBeenCalled();
    });

    it('should throw when query state is not a string', async () => {
      const req = createRequestMock({
        query: { state: ['a', 'b'] },
        cookies: { 'oauth-state': 'some' },
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('should throw when cookie state is not a string', async () => {
      const req = createRequestMock({
        query: { state: 'some' },
        cookies: { 'oauth-state': { not: 'a string' } },
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('should throw when query and cookie states differ', async () => {
      const req = createRequestMock({
        query: { state: 'query-state' },
        cookies: { 'oauth-state': 'cookie-state' },
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.validateState(req, res)).rejects.toThrow(
        'Not equal OAuth state',
      );
      expect(redis.getAndDel).not.toHaveBeenCalled();
    });

    it('should throw when states have different lengths', async () => {
      const req = createRequestMock({
        query: { state: 'short' },
        cookies: { 'oauth-state': 'much-longer-value' },
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toThrow(
        'Not equal OAuth state',
      );
    });

    it('should throw when redis has no stored hash for the state', async () => {
      const state = randomUUID();
      redis.getAndDel.mockResolvedValue(null);

      const req = createRequestMock({
        query: { state },
        cookies: { 'oauth-state': state },
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.validateState(req, res)).rejects.toThrow(
        'Invalid OAuth state',
      );
    });

    it('should clear the cookie even when validation fails', async () => {
      const req = createRequestMock({
        query: {},
        cookies: {},
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(res.clearCookie).toHaveBeenCalledTimes(1);
    });

    it('should propagate errors from redis.getAndDel', async () => {
      const state = randomUUID();
      redis.getAndDel.mockRejectedValue(new Error('redis down'));

      const req = createRequestMock({
        query: { state },
        cookies: { 'oauth-state': state },
      });
      const res = createResponseMock();

      await expect(service.validateState(req, res)).rejects.toThrow('redis down');
      expect(res.clearCookie).toHaveBeenCalledTimes(1);
    });
  });
});