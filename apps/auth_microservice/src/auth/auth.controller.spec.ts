import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';

// Hoisted mock for the JWT config values used by the controller.
const { mockJwtConfig } = vi.hoisted(() => ({
    mockJwtConfig: {
        accessSecret: 'test-access-secret-at-least-32-chars!!',
        refreshSecret: 'test-refresh-secret-at-least-32-chars!',
        accessTtl: 900,      // 15 min in seconds
        refreshTtl: 2592000, // 30 days in seconds
  },
}));

// Mock the jwtConfig provider so we can inject a predictable value.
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
import type { CreateUserDto } from '../users/dto/create-user.dto.js';
import type { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import type { GoogleUserDto } from './dto/google-user.dto.js';

const tokensFixture: TokensDto = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
} as TokensDto;

// Helper that builds a minimal Express Response mock.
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

// Helper that builds a minimal Express Request mock with optional cookies.
function createRequestMock(cookies: Record<string, string> = {}, user?: unknown) {
  return {
    cookies,
    user,
  } as unknown as Request & { cookies: Record<string, string>; user?: unknown };
}

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    login: ReturnType<typeof vi.fn>;
    signup: ReturnType<typeof vi.fn>;
    refreshTokens: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    googleLogin: ReturnType<typeof vi.fn>;
  };
  let configService: { getOrThrow: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authService = {
      login: vi.fn(),
      signup: vi.fn(),
      refreshTokens: vi.fn(),
      logout: vi.fn(),
      googleLogin: vi.fn(),
    };
    configService = { getOrThrow: vi.fn() };

    controller = new AuthController(
      authService as unknown as AuthService,
      configService as unknown as ConfigService,
      mockJwtConfig,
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

    it('should propagate errors from authService.login', async () => {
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
      const req = createRequestMock({ refreshToken: undefined as unknown as string });
      const res = createResponseMock();

      await expect(controller.refreshTokens(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('should call authService.refreshTokens and set new cookies', async () => {
      authService.refreshTokens.mockResolvedValue(tokensFixture);
      const req = createRequestMock({ refreshToken: 'old-refresh' });
      const res = createResponseMock();

      const result = await controller.refreshTokens(req, res);

      expect(authService.refreshTokens).toHaveBeenCalledWith({
        refreshToken: 'old-refresh',
      } as RefreshTokensDto);
      expect(res.cookie).toHaveBeenCalledWith('accessToken', 'access-token', expect.any(Object));
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'refresh-token', expect.any(Object));
      expect(result).toEqual(tokensFixture);
    });
  });

  describe('logout', () => {
    it('should throw UnauthorizedException when refresh token is missing', async () => {
      const req = createRequestMock();
      const res = createResponseMock();

      await expect(controller.logout(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      // clearCookie is still called in the finally block
      expect(res.clearCookie).toHaveBeenCalledTimes(2);
      expect(authService.logout).not.toHaveBeenCalled();
    });

    it('should call authService.logout and clear both cookies on success', async () => {
      authService.logout.mockResolvedValue(undefined);
      const req = createRequestMock({ refreshToken: 'refresh' });
      const res = createResponseMock();

      await controller.logout(req, res);

      expect(authService.logout).toHaveBeenCalledWith({ refreshToken: 'refresh' });
      expect(res.clearCookie).toHaveBeenCalledWith(
        'accessToken',
        expect.objectContaining({ path: '/' }),
      );
      expect(res.clearCookie).toHaveBeenCalledWith(
        'refreshToken',
        expect.objectContaining({ path: '/auth' }),
      );
    });

    it('should still clear cookies if authService.logout throws', async () => {
      authService.logout.mockRejectedValue(new Error('redis down'));
      const req = createRequestMock({ refreshToken: 'refresh' });
      const res = createResponseMock();

      await expect(controller.logout(req, res)).rejects.toThrow('redis down');
      expect(res.clearCookie).toHaveBeenCalledTimes(2);
    });
  });

  describe('googleAuthCallback', () => {
    it('should call authService.googleLogin, set cookies and redirect', async () => {
      authService.googleLogin.mockResolvedValue(tokensFixture);
      configService.getOrThrow.mockReturnValue('https://app.example.com/home');

      const req = createRequestMock({}, { email: 'g@b.com' } as GoogleUserDto);
      const res = createResponseMock();

      await controller.googleAuthCallback(req, res);

      expect(authService.googleLogin).toHaveBeenCalledWith({ email: 'g@b.com' });
      expect(res.cookie).toHaveBeenCalledWith('accessToken', 'access-token', expect.any(Object));
      expect(res.cookie).toHaveBeenCalledWith('refreshToken', 'refresh-token', expect.any(Object));
      expect(configService.getOrThrow).toHaveBeenCalledWith('GOOGLE_AUTH_SUCCESS_REDIRECT');
      expect(res.redirect).toHaveBeenCalledWith('https://app.example.com/home');
    });

    it('should propagate errors from authService.googleLogin and not redirect', async () => {
      authService.googleLogin.mockRejectedValue(new Error('google fail'));
      const req = createRequestMock({}, { email: 'g@b.com' } as GoogleUserDto);
      const res = createResponseMock();

      await expect(controller.googleAuthCallback(req, res)).rejects.toThrow('google fail');
      expect(res.redirect).not.toHaveBeenCalled();
    });
  });
});