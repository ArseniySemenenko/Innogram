import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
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
vi.mock('./config/jwt.config.js', () => ({
  jwtConfig: {
    KEY: Symbol('jwtConfig'),
  },
}));

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { OauthGoogleService } from './oauth-google/oauth-google.service.js';
import { ConfigService } from '@nestjs/config';
import type { TokensDto } from './dto/tokens.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { CreateUserDto } from '../users/dto/create-user.dto.js';
import type { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import type { GoogleUserDto } from './dto/google-user.dto.js';

const tokensFixture = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
} as TokensDto;

// Builds a minimal Express Response mock with the methods used by the controller.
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

// Builds a minimal Express Request mock with optional cookies / user.
function createRequestMock(
  overrides: Partial<{
    cookies: Record<string, string>;
    user: GoogleUserDto;
  }> = {},
) {
  return {
    cookies: overrides.cookies ?? {},
    user: overrides.user,
  } as unknown as Request & {
    cookies: Record<string, string>;
    user?: GoogleUserDto;
  };
}

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    login: ReturnType<typeof vi.fn>;
    signup: ReturnType<typeof vi.fn>;
    refreshTokens: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };
  let configService: { getOrThrow: ReturnType<typeof vi.fn> };
  let oauthGoogle: { googleLogin: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authService = {
      login: vi.fn(),
      signup: vi.fn(),
      refreshTokens: vi.fn(),
      logout: vi.fn(),
    };
    configService = { getOrThrow: vi.fn() };
    oauthGoogle = { googleLogin: vi.fn() };

    controller = new AuthController(
      authService as unknown as AuthService,
      configService as unknown as ConfigService,
      mockJwtConfig as unknown as ConfigType<
        typeof import('./config/jwt.config.js').jwtConfig
      >,
      oauthGoogle as unknown as OauthGoogleService,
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
        maxAge: mockJwtConfig.accessTtl * 1000,
      });
      expect(res.clearCookie).toHaveBeenCalledWith('refreshToken', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/auth',
        maxAge: mockJwtConfig.refreshTtl * 1000,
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
    it('should be a no-op (guard handles the flow)', () => {
      expect(controller.googleAuth()).toBeUndefined();
    });
  });

  describe('googleAuthCallback', () => {
    it('should read req.user, call oauthGoogle.googleLogin, set cookies and redirect', async () => {
      const googleUser = {
        id: 'google-id',
        email: 'g@b.com',
        name: 'G User',
      } as GoogleUserDto;

      oauthGoogle.googleLogin.mockResolvedValue(tokensFixture);
      configService.getOrThrow.mockReturnValue('https://app.example.com/home');

      const req = createRequestMock({ user: googleUser });
      const res = createResponseMock();

      await controller.googleAuthCallback(req, res);

      expect(oauthGoogle.googleLogin).toHaveBeenCalledWith(googleUser);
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

    it('should propagate errors from oauthGoogle.googleLogin and not set cookies or redirect', async () => {
      oauthGoogle.googleLogin.mockRejectedValue(new Error('google fail'));
      const req = createRequestMock({
        user: { id: 'google-id', email: 'g@b.com', name: 'G User' } as GoogleUserDto,
      });
      const res = createResponseMock();

      await expect(controller.googleAuthCallback(req, res)).rejects.toThrow(
        'google fail',
      );
      expect(res.cookie).not.toHaveBeenCalled();
      expect(res.redirect).not.toHaveBeenCalled();
    });
  });
});