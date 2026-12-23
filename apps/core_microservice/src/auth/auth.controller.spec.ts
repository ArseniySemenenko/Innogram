import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { jwtConfig } from './config/jwt.config.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { ValidateAccessTokenDto } from './dto/validate-access-token.dto.js';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;
  let configService: ConfigService;

  const mockTokens = {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  };

  const mockJwtConfig = {
    accessSecret: 'test-access-secret-32-chars-long!!',
    refreshSecret: 'test-refresh-secret-32-chars-long!',
    accessTtl: 900,
    refreshTtl: 604800,
  };

  const mockAuthService = {
    validateSession: vi.fn(),
    login: vi.fn(),
    signup: vi.fn(),
    refreshTokens: vi.fn(),
    logout: vi.fn(),
    googleAuth: vi.fn(),
    googleCallback: vi.fn(),
  };

  const mockConfigService = {
    getOrThrow: vi.fn(),
  };

  const createMockResponse = () =>
    ({
      cookie: vi.fn(),
      clearCookie: vi.fn(),
      redirect: vi.fn(),
    }) as unknown as Response;

  const expectAuthCookiesSet = (res: Response) => {
    expect(res.cookie).toHaveBeenCalledWith('accessToken', mockTokens.accessToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: mockJwtConfig.accessTtl * 1000,
    });
    expect(res.cookie).toHaveBeenCalledWith('refreshToken', mockTokens.refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/auth',
      maxAge: mockJwtConfig.refreshTtl * 1000,
    });
  };

  const expectAuthCookiesCleared = (res: Response) => {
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
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
        {
          provide: jwtConfig.KEY,
          useValue: mockJwtConfig,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
    configService = module.get<ConfigService>(ConfigService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('validateSession', () => {
    const dto: ValidateAccessTokenDto = {
      accessToken: 'valid-access-token',
    };

    const mockValidUser = {
      userId: 'user-uuid-123',
      email: 'shelby123@mail.com',
    };

    it('should call authService.validateSession and return valid user', async () => {
      mockAuthService.validateSession.mockResolvedValue(mockValidUser);

      const result = await controller.validateSession(dto);

      expect(authService.validateSession).toHaveBeenCalledTimes(1);
      expect(authService.validateSession).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockValidUser);
    });

    it('should propagate UnauthorizedException when token is invalid', async () => {
      mockAuthService.validateSession.mockRejectedValue(
        new UnauthorizedException('Invalid or expired token'),
      );

      await expect(controller.validateSession(dto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('login', () => {
    const dto: LoginDto = {
      email: 'shelby123@mail.com',
      password: 'Password123!',
    };

    it('should login, set auth cookies, and return tokens', async () => {
      const res = createMockResponse();
      mockAuthService.login.mockResolvedValue(mockTokens);

      const result = await controller.login(dto, res);

      expect(authService.login).toHaveBeenCalledWith(dto);
      expectAuthCookiesSet(res);
      expect(result).toEqual(mockTokens);
    });

    it('should propagate UnauthorizedException and not set cookies on failure', async () => {
      const res = createMockResponse();
      mockAuthService.login.mockRejectedValue(new UnauthorizedException());

      await expect(controller.login(dto, res)).rejects.toThrow(UnauthorizedException);
      expect(res.cookie).not.toHaveBeenCalled();
    });
  });

  describe('signup', () => {
    const dto: CreateUserDto = {
      name: 'Tomas Shelby',
      email: 'shelby123@mail.com',
      phone: '+375259217460',
      password: 'Password123!',
    };

    it('should signup, set auth cookies, and return tokens', async () => {
      const res = createMockResponse();
      mockAuthService.signup.mockResolvedValue(mockTokens);

      const result = await controller.signup(dto, res);

      expect(authService.signup).toHaveBeenCalledWith(dto);
      expectAuthCookiesSet(res);
      expect(result).toEqual(mockTokens);
    });

    it('should propagate ConflictException and not set cookies if user exists', async () => {
      const res = createMockResponse();
      mockAuthService.signup.mockRejectedValue(new ConflictException('Resource already exists'));

      await expect(controller.signup(dto, res)).rejects.toThrow(ConflictException);
      expect(res.cookie).not.toHaveBeenCalled();
    });
  });

  describe('refreshTokens', () => {
    it('should read refreshToken from cookies, refresh tokens, update cookies, and return them', async () => {
      const req = {
        cookies: { refreshToken: 'valid-refresh-token' },
      } as unknown as Request;
      const res = createMockResponse();
      mockAuthService.refreshTokens.mockResolvedValue(mockTokens);

      const result = await controller.refreshTokens(req, res);

      expect(authService.refreshTokens).toHaveBeenCalledWith({
        refreshToken: 'valid-refresh-token',
      });
      expectAuthCookiesSet(res);
      expect(result).toEqual(mockTokens);
    });

    it('should throw UnauthorizedException when refreshToken cookie is missing', async () => {
      const req = { cookies: {} } as unknown as Request;
      const res = createMockResponse();

      await expect(controller.refreshTokens(req, res)).rejects.toThrow(
        new UnauthorizedException('Invalid refresh token'),
      );
      expect(authService.refreshTokens).not.toHaveBeenCalled();
      expect(res.cookie).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when refreshToken cookie is not a string', async () => {
      const req = { cookies: { refreshToken: 12345 } } as unknown as Request;
      const res = createMockResponse();

      await expect(controller.refreshTokens(req, res)).rejects.toThrow(
        new UnauthorizedException('Invalid refresh token'),
      );
      expect(authService.refreshTokens).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('should call authService.logout and clear auth cookies', async () => {
      const req = {
        cookies: { refreshToken: 'valid-refresh-token' },
      } as unknown as Request;
      const res = createMockResponse();
      mockAuthService.logout.mockResolvedValue(undefined);

      await controller.logout(req, res);

      expect(authService.logout).toHaveBeenCalledWith({
        refreshToken: 'valid-refresh-token',
      });
      expectAuthCookiesCleared(res);
    });

    it('should throw UnauthorizedException and still clear cookies if refreshToken is missing', async () => {
      const req = { cookies: {} } as unknown as Request;
      const res = createMockResponse();

      await expect(controller.logout(req, res)).rejects.toThrow(
        new UnauthorizedException('Invalid refresh token'),
      );
      expect(authService.logout).not.toHaveBeenCalled();
      expectAuthCookiesCleared(res);
    });

    it('should clear cookies even when authService.logout throws', async () => {
      const req = {
        cookies: { refreshToken: 'expired-refresh-token' },
      } as unknown as Request;
      const res = createMockResponse();
      mockAuthService.logout.mockRejectedValue(
        new UnauthorizedException('Invalid or expired token'),
      );

      await expect(controller.logout(req, res)).rejects.toThrow(UnauthorizedException);
      expectAuthCookiesCleared(res);
    });
  });

  describe('googleAuth', () => {
    it('should redirect to URL returned by authService.googleAuth', async () => {
      const res = createMockResponse();
      const googleUrl = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=123';
      mockAuthService.googleAuth.mockResolvedValue(googleUrl);

      await controller.googleAuth(res);

      expect(authService.googleAuth).toHaveBeenCalledTimes(1);
      expect(res.redirect).toHaveBeenCalledWith(googleUrl);
    });
  });

  describe('googleCallback', () => {
    const redirectUrl = 'https://app.example.com/dashboard';

    it('should pass query string to authService.googleCallback, set cookies, and redirect', async () => {
      const req = {
        originalUrl: '/auth/google/callback?code=abc123&state=xyz',
      } as unknown as Request;
      const res = createMockResponse();

      mockAuthService.googleCallback.mockResolvedValue(mockTokens);
      mockConfigService.getOrThrow.mockReturnValue(redirectUrl);

      await controller.googleCallback(req, res);

      expect(authService.googleCallback).toHaveBeenCalledWith('?code=abc123&state=xyz');
      expectAuthCookiesSet(res);
      expect(configService.getOrThrow).toHaveBeenCalledWith('GOOGLE_AUTH_SUCCESS_REDIRECT');
      expect(res.redirect).toHaveBeenCalledWith(redirectUrl);
    });

    it('should pass empty string when originalUrl has no query params', async () => {
      const req = {
        originalUrl: '/auth/google/callback',
      } as unknown as Request;
      const res = createMockResponse();

      mockAuthService.googleCallback.mockResolvedValue(mockTokens);
      mockConfigService.getOrThrow.mockReturnValue(redirectUrl);

      await controller.googleCallback(req, res);

      expect(authService.googleCallback).toHaveBeenCalledWith('');
      expectAuthCookiesSet(res);
      expect(res.redirect).toHaveBeenCalledWith(redirectUrl);
    });
  });
});