import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ConfigType } from '@nestjs/config';

// Hoisted mock for the JWT config. Includes secret fields so the object
// structurally matches `ConfigType<typeof jwtConfig>` (JwtConfig).
const { mockJwtConfig } = vi.hoisted(() => ({
  mockJwtConfig: {
    accessTtl: 900,          // 15 min in seconds
    refreshTtl: 2592000,     // 30 days in seconds
    accessSecret: 'access-secret-test',
    refreshSecret: 'refresh-secret-test',
  },
}));

// Mock the jwtConfig provider so the @Inject(jwtConfig.KEY) token exists.
vi.mock('./config/jwt.config.js', () => ({
  jwtConfig: {
    KEY: Symbol('jwtConfig'),
  },
}));

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { ConfigService } from '@nestjs/config';
import type { TokensDto } from './dto/tokens.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { RefreshTokensDto } from './dto/refresh-tokens.dto.js';

const tokensFixture = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
} as TokensDto;

// Minimal Express Response mock with the methods used by the controller.
function createResponseMock() {
  return {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
    redirect: vi.fn(),
  } as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
    redirect: ReturnType<typeof vi.fn>;
  };
}

// Minimal Express Request mock with optional cookies / originalUrl.
function createRequestMock(
  overrides: Partial<{ cookies: Record<string, string>; originalUrl: string }> = {},
) {
  return {
    cookies: overrides.cookies ?? {},
    originalUrl: overrides.originalUrl ?? '/',
  } as unknown as Request & {
    cookies: Record<string, string>;
    originalUrl: string;
  };
}

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    login: ReturnType<typeof vi.fn>;
    signup: ReturnType<typeof vi.fn>;
    refreshTokens: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    googleAuth: ReturnType<typeof vi.fn>;
    googleCallback: ReturnType<typeof vi.fn>;
  };
  let configService: { getOrThrow: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authService = {
      login: vi.fn(),
      signup: vi.fn(),
      refreshTokens: vi.fn(),
      logout: vi.fn(),
      googleAuth: vi.fn(),
      googleCallback: vi.fn(),
    };
    configService = { getOrThrow: vi.fn() };

    controller = new AuthController(
      authService as unknown as AuthService,
      mockJwtConfig as unknown as ConfigType<typeof import('./config/jwt.config.js').jwtConfig>,
      configService as unknown as ConfigService,
    );
  });

  describe('login', () => {
    it('should call authService.login and set both cookies', async () => {
      authService.login.mockResolvedValue(tokensFixture);
      const res = createResponseMock();
      const dto = { email: 'a@b.com', password: 'secret' } as LoginDto;

      const result = await controller.login(dto, res);

      expect(authService.login).toHaveBeenCalledWith(dto);
      expect(res.cookie).toHaveBeenCalledWith('accessToken', 'access-token', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge: mockJwtConfig.accessTtl * 1000,
      });
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'refresh-token', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/auth',
        maxAge: mockJwtConfig.refreshTtl * 1000,
      });
      expect(result).toEqual(tokensFixture);
    });

    it('should propagate errors from authService.login and not set cookies', async () => {
      authService.login.mockRejectedValue(new UnauthorizedException());
      const res = createResponseMock();

      await expect(
        controller.login({ email: 'a@b.com', password: 'bad' } as LoginDto, res),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(res.cookie).not.toHaveBeenCalled();
    });
  });

  describe('signup', () => {
    it('should call authService.signup and set both cookies', async () => {
      authService.signup.mockResolvedValue(tokensFixture);
      const res = createResponseMock();
      const dto = { email: 'a@b.com', password: 'secret' } as CreateUserDto;

      const result = await controller.signup(dto, res);

      expect(authService.signup).toHaveBeenCalledWith(dto);
      expect(res.cookie).toHaveBeenCalledTimes(2);
      expect(res.cookie).toHaveBeenCalledWith('accessToken', 'access-token', expect.any(Object));
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'refresh-token', expect.any(Object));
      expect(result).toEqual(tokensFixture);
    });

    it('should propagate errors from authService.signup', async () => {
      authService.signup.mockRejectedValue(new Error('conflict'));
      const res = createResponseMock();

      await expect(
        controller.signup({ email: 'a@b.com', password: 'secret' } as CreateUserDto, res),
      ).rejects.toThrow('conflict');
      expect(res.cookie).not.toHaveBeenCalled();
    });
  });

  describe('refreshTokens', () => {
    it('should throw UnauthorizedException when refresh token cookie is missing', async () => {
      const req = createRequestMock();
      const res = createResponseMock();

      await expect(controller.refreshTokens(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(authService.refreshTokens).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when refresh token cookie is not a string', async () => {
      const req = createRequestMock({
        cookies: { refreshToken: undefined as unknown as string },
      });
      const res = createResponseMock();

      await expect(controller.refreshTokens(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('should call authService.refreshTokens and set new cookies', async () => {
      authService.refreshTokens.mockResolvedValue(tokensFixture);
      const req = createRequestMock({ cookies: { refreshToken: 'old-refresh' } });
      const res = createResponseMock();

      const result = await controller.refreshTokens(req, res);

      expect(authService.refreshTokens).toHaveBeenCalledWith({
        refreshToken: 'old-refresh',
      } as RefreshTokensDto);
      expect(res.cookie).toHaveBeenCalledWith('accessToken', 'access-token', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge: mockJwtConfig.accessTtl * 1000,
      });
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'refresh-token', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/auth',
        maxAge: mockJwtConfig.refreshTtl * 1000,
      });
      expect(result).toEqual(tokensFixture);
    });
  });

  describe('logout', () => {
    it('should throw UnauthorizedException when refresh token is missing but still clear cookies', async () => {
      const req = createRequestMock();
      const res = createResponseMock();

      await expect(controller.logout(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(authService.logout).not.toHaveBeenCalled();
      expect(res.clearCookie).toHaveBeenCalledTimes(2);
      expect(res.clearCookie).toHaveBeenCalledWith('accessToken', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
      });
      expect(res.clearCookie).toHaveBeenCalledWith('refreshToken', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/auth',
      });
    });

    it('should call authService.logout and clear both cookies on success', async () => {
      authService.logout.mockResolvedValue(undefined);
      const req = createRequestMock({ cookies: { refreshToken: 'refresh' } });
      const res = createResponseMock();

      await controller.logout(req, res);

      expect(authService.logout).toHaveBeenCalledWith({ refreshToken: 'refresh' });
      expect(res.clearCookie).toHaveBeenCalledTimes(2);
    });

    it('should still clear cookies if authService.logout throws', async () => {
      authService.logout.mockRejectedValue(new Error('redis down'));
      const req = createRequestMock({ cookies: { refreshToken: 'refresh' } });
      const res = createResponseMock();

      await expect(controller.logout(req, res)).rejects.toThrow('redis down');
      expect(res.clearCookie).toHaveBeenCalledTimes(2);
    });
  });

  describe('googleAuth', () => {
    it('should redirect to the URL returned by authService.googleAuth', async () => {
      authService.googleAuth.mockResolvedValue(
        'https://accounts.google.com/o/oauth2/v2/auth?x=1',
      );
      const res = createResponseMock();

      await controller.googleAuth(res);

      expect(authService.googleAuth).toHaveBeenCalledTimes(1);
      expect(res.redirect).toHaveBeenCalledWith(
        'https://accounts.google.com/o/oauth2/v2/auth?x=1',
      );
    });

    it('should propagate errors from authService.googleAuth and not redirect', async () => {
      authService.googleAuth.mockRejectedValue(new Error('google down'));
      const res = createResponseMock();

      await expect(controller.googleAuth(res)).rejects.toThrow('google down');
      expect(res.redirect).not.toHaveBeenCalled();
    });
  });

  describe('googleCallback', () => {
    it('should pass the query string from originalUrl to authService.googleCallback', async () => {
      authService.googleCallback.mockResolvedValue(tokensFixture);
      configService.getOrThrow.mockReturnValue('https://app.example.com/home');

      const req = createRequestMock({
        originalUrl: '/auth/google/callback?code=abc&state=xyz',
      });
      const res = createResponseMock();

      await controller.googleCallback(req, res);

      expect(authService.googleCallback).toHaveBeenCalledWith('?code=abc&state=xyz');
      expect(res.cookie).toHaveBeenCalledWith('accessToken', 'access-token', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge: mockJwtConfig.accessTtl * 1000,
      });
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'refresh-token', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/auth',
        maxAge: mockJwtConfig.refreshTtl * 1000,
      });
      expect(configService.getOrThrow).toHaveBeenCalledWith(
        'GOOGLE_AUTH_SUCCESS_REDIRECT',
      );
      expect(res.redirect).toHaveBeenCalledWith('https://app.example.com/home');
    });

    it('should pass an empty string when originalUrl has no query string', async () => {
      authService.googleCallback.mockResolvedValue(tokensFixture);
      configService.getOrThrow.mockReturnValue('https://app.example.com/home');

      const req = createRequestMock({ originalUrl: '/auth/google/callback' });
      const res = createResponseMock();

      await controller.googleCallback(req, res);

      expect(authService.googleCallback).toHaveBeenCalledWith('');
      expect(res.redirect).toHaveBeenCalledWith('https://app.example.com/home');
    });

    it('should propagate errors from authService.googleCallback and not set cookies', async () => {
      authService.googleCallback.mockRejectedValue(new Error('bad code'));
      const req = createRequestMock({
        originalUrl: '/auth/google/callback?code=bad',
      });
      const res = createResponseMock();

      await expect(controller.googleCallback(req, res)).rejects.toThrow('bad code');
      expect(res.cookie).not.toHaveBeenCalled();
      expect(res.redirect).not.toHaveBeenCalled();
    });
  });
});