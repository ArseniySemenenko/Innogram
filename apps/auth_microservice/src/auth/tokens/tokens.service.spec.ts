import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';

// Hoisted JWT config mock. Includes secret fields so the object
// structurally matches ConfigType<typeof jwtConfig> (JwtConfig).
const { mockJwtConfig } = vi.hoisted(() => ({
  mockJwtConfig: {
    accessTtl: 900,          // 15 min in seconds
    refreshTtl: 2592000,     // 30 days in seconds
    accessSecret: 'access-secret-test',
    refreshSecret: 'refresh-secret-test',
  },
}));

// Mock the jwtConfig provider so @Inject(jwtConfig.KEY) has a token.
vi.mock('../config/jwt.config.js', () => ({
  jwtConfig: {
    KEY: Symbol('jwtConfig'),
  },
}));

import { TokensService } from './tokens.service.js';
import { JwtService } from '@nestjs/jwt';

describe('TokensService', () => {
  let service: TokensService;
  let jwtService: {
    signAsync: ReturnType<typeof vi.fn>;
    verifyAsync: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    jwtService = {
      signAsync: vi.fn(),
      verifyAsync: vi.fn(),
    };

    service = new TokensService(
      jwtService as unknown as JwtService,
      mockJwtConfig as unknown as ConfigType<
        typeof import('../config/jwt.config.js').jwtConfig
      >,
    );
  });

  describe('generateTokens', () => {
    it('should sign access and refresh tokens with correct payloads and options', async () => {
      jwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');

      const result = await service.generateTokens('user-id', 'a@b.com', 'sid-1');

      expect(jwtService.signAsync).toHaveBeenCalledTimes(2);

      // Access token payload and options
      const accessCall = jwtService.signAsync.mock.calls[0]!;
      const [accessPayload, accessOptions] = accessCall;
      expect(accessPayload).toMatchObject({
        sub: 'user-id',
        email: 'a@b.com',
        type: 'access',
        sid: 'sid-1',
      });
      expect(accessPayload.jit).toBeUndefined();
      expect(accessOptions).toEqual({
        secret: mockJwtConfig.accessSecret,
        expiresIn: mockJwtConfig.accessTtl,
      });

      // Refresh token payload and options
      const refreshCall = jwtService.signAsync.mock.calls[1]!;
      const [refreshPayload, refreshOptions] = refreshCall;
      expect(refreshPayload).toMatchObject({
        sub: 'user-id',
        email: 'a@b.com',
        type: 'refresh',
        sid: 'sid-1',
      });
      // jit is generated per refresh token via randomUUID()
      expect(typeof refreshPayload.jit).toBe('string');
      expect(refreshPayload.jit.length).toBeGreaterThan(0);
      expect(refreshOptions).toEqual({
        secret: mockJwtConfig.refreshSecret,
        expiresIn: mockJwtConfig.refreshTtl,
      });

      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      });
    });

    it('should generate a different jit for each refresh token', async () => {
      jwtService.signAsync.mockResolvedValue('token');

      await service.generateTokens('user-id', 'a@b.com', 'sid-1');
      await service.generateTokens('user-id', 'a@b.com', 'sid-1');

      const firstJit = jwtService.signAsync.mock.calls[1]![0].jit;
      const secondJit = jwtService.signAsync.mock.calls[3]![0].jit;

      expect(firstJit).not.toBe(secondJit);
    });

    it('should propagate errors from jwtService.signAsync', async () => {
      jwtService.signAsync.mockRejectedValue(new Error('sign failed'));

      await expect(
        service.generateTokens('user-id', 'a@b.com', 'sid-1'),
      ).rejects.toThrow('sign failed');
    });
  });

  describe('verifyAccessToken', () => {
    it('should verify the token with the access secret and return the payload', async () => {
      const payload = {
        sub: 'user-id',
        email: 'a@b.com',
        type: 'access',
        sid: 'sid-1',
      };
      jwtService.verifyAsync.mockResolvedValue(payload);

      const result = await service.verifyAccessToken('token');

      expect(jwtService.verifyAsync).toHaveBeenCalledWith('token', {
        secret: mockJwtConfig.accessSecret,
      });
      expect(result).toBe(payload);
    });

    it('should throw UnauthorizedException when token type is not "access"', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-id',
        email: 'a@b.com',
        type: 'refresh',
        sid: 'sid-1',
      });

      await expect(service.verifyAccessToken('token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.verifyAccessToken('token')).rejects.toThrow(
        'Invalid or expired token',
      );
    });

    it('should throw UnauthorizedException when sid is missing', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-id',
        email: 'a@b.com',
        type: 'access',
      });

      await expect(service.verifyAccessToken('token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when verifyAsync rejects', async () => {
      jwtService.verifyAsync.mockRejectedValue(new Error('invalid signature'));

      await expect(service.verifyAccessToken('token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('verifyRefreshToken', () => {
    it('should verify the token with the refresh secret and return the payload', async () => {
      const payload = {
        sub: 'user-id',
        email: 'a@b.com',
        type: 'refresh',
        sid: 'sid-1',
        jit: 'some-uuid',
      };
      jwtService.verifyAsync.mockResolvedValue(payload);

      const result = await service.verifyRefreshToken('token');

      expect(jwtService.verifyAsync).toHaveBeenCalledWith('token', {
        secret: mockJwtConfig.refreshSecret,
      });
      expect(result).toBe(payload);
    });

    it('should throw UnauthorizedException when token type is not "refresh"', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-id',
        email: 'a@b.com',
        type: 'access',
        sid: 'sid-1',
      });

      await expect(service.verifyRefreshToken('token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when sid is missing', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-id',
        email: 'a@b.com',
        type: 'refresh',
        jit: 'some-uuid',
      });

      await expect(service.verifyRefreshToken('token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException when verifyAsync rejects', async () => {
      jwtService.verifyAsync.mockRejectedValue(new Error('expired'));

      await expect(service.verifyRefreshToken('token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });
});