import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import { ValidateAccessTokenDto } from './dto/validate-access-token.dto.js';
import { GoogleUserDto } from './dto/google-user.dto.js';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;

  const mockTokens = {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  };

  const mockAuthService = {
    login: vi.fn(),
    validateSession: vi.fn(),
    signup: vi.fn(),
    refreshTokens: vi.fn(),
    logout: vi.fn(),
    googleLogin: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    })
      .overrideGuard(GoogleAuthGuard)
      .useValue({ canActivate: vi.fn(() => true) })
      .compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('login', () => {
    const dto: LoginDto = {
      email: 'shelby123@mail.com',
      password: 'Password123!',
    };

    it('should call authService.login with dto and return tokens', async () => {
      mockAuthService.login.mockResolvedValue(mockTokens);

      const result = await controller.login(dto);

      expect(authService.login).toHaveBeenCalledTimes(1);
      expect(authService.login).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockTokens);
    });

    it('should propagate UnauthorizedException when login fails', async () => {
      mockAuthService.login.mockRejectedValue(new UnauthorizedException());

      await expect(controller.login(dto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('validateSession', () => {
    const dto: ValidateAccessTokenDto = {
      accessToken: 'valid-access-token',
    };

    const mockValidUser = {
      id: 'user-uuid-123',
      email: 'shelby123@mail.com',
    };

    it('should call authService.validateSession with dto and return valid user', async () => {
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

  describe('signup', () => {
    const dto: CreateUserDto = {
      name: 'Tomas Shelby',
      email: 'shelby123@mail.com',
      phone: '+375259217460',
      password: 'Password123!',
    };

    it('should call authService.signup with dto and return tokens', async () => {
      mockAuthService.signup.mockResolvedValue(mockTokens);

      const result = await controller.signup(dto);

      expect(authService.signup).toHaveBeenCalledTimes(1);
      expect(authService.signup).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockTokens);
    });

    it('should propagate ConflictException if user already exists', async () => {
      mockAuthService.signup.mockRejectedValue(new ConflictException('Resource already exists'));

      await expect(controller.signup(dto)).rejects.toThrow(ConflictException);
    });
  });

  describe('refreshTokens', () => {
    const dto: RefreshTokensDto = {
      refreshToken: 'valid-refresh-token',
    };

    it('should call authService.refreshTokens with dto and return new tokens', async () => {
      mockAuthService.refreshTokens.mockResolvedValue(mockTokens);

      const result = await controller.refreshTokens(dto);

      expect(authService.refreshTokens).toHaveBeenCalledTimes(1);
      expect(authService.refreshTokens).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockTokens);
    });

    it('should propagate UnauthorizedException when refresh token is invalid', async () => {
      mockAuthService.refreshTokens.mockRejectedValue(
        new UnauthorizedException('Invalid or expired token'),
      );

      await expect(controller.refreshTokens(dto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    const dto: RefreshTokensDto = {
      refreshToken: 'valid-refresh-token',
    };

    it('should call authService.logout with dto', async () => {
      mockAuthService.logout.mockResolvedValue(undefined);

      const result = await controller.logout(dto);

      expect(authService.logout).toHaveBeenCalledTimes(1);
      expect(authService.logout).toHaveBeenCalledWith(dto);
      expect(result).toBeUndefined();
    });

    it('should propagate UnauthorizedException when refresh token is invalid', async () => {
      mockAuthService.logout.mockRejectedValue(
        new UnauthorizedException('Invalid or expired token'),
      );

      await expect(controller.logout(dto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('googleAuth', () => {
    it('should be defined and return undefined', () => {
      expect(controller.googleAuth()).toBeUndefined();
    });
  });

  describe('googleAuthCallback', () => {
    const googleUser: GoogleUserDto = {
      id: 'google-user-id-123',
      name: 'Tomas Shelby',
      email: 'shelby123@mail.com',
    };

    it('should extract req.user and call authService.googleLogin', async () => {
      const mockReq = { user: googleUser } as unknown as Request;
      mockAuthService.googleLogin.mockResolvedValue(mockTokens);

      const result = await controller.googleAuthCallback(mockReq);

      expect(authService.googleLogin).toHaveBeenCalledTimes(1);
      expect(authService.googleLogin).toHaveBeenCalledWith(googleUser);
      expect(result).toEqual(mockTokens);
    });

    it('should propagate errors if googleLogin fails', async () => {
      const mockReq = { user: googleUser } as unknown as Request;
      mockAuthService.googleLogin.mockRejectedValue(new UnauthorizedException());

      await expect(controller.googleAuthCallback(mockReq)).rejects.toThrow(UnauthorizedException);
    });
  });
});