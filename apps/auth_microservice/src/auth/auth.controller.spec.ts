import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request } from 'express';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import type { LoginDto } from './dto/login.dto.js';
import type { CreateUserDto } from '../users/dto/create-user.dto.js';
import type { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import type { TokensDto } from './dto/tokens.dto.js';
import type { GoogleUserDto } from './dto/google-user.dto.js';

const tokensFixture: TokensDto = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
} as TokensDto;

const googleUserFixture: GoogleUserDto = {
  id: 'google-user-id',
  email: 'g@b.com',
  name: 'G User',
};

// Minimal Express Request mock carrying `user`.
function createRequestMock(user?: GoogleUserDto) {
  return { user } as unknown as Request & { user?: GoogleUserDto };
}

describe('AuthController (internal)', () => {
  let controller: AuthController;
  let authService: {
    login: ReturnType<typeof vi.fn>;
    signup: ReturnType<typeof vi.fn>;
    refreshTokens: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    googleLogin: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    authService = {
      login: vi.fn(),
      signup: vi.fn(),
      refreshTokens: vi.fn(),
      logout: vi.fn(),
      googleLogin: vi.fn(),
    };

    controller = new AuthController(authService as unknown as AuthService);
  });

  describe('login', () => {
    it('should delegate to authService.login and return its result', async () => {
      authService.login.mockResolvedValue(tokensFixture);
      const dto = { email: 'a@b.com', password: 'secret' } as LoginDto;

      const result = await controller.login(dto);

      expect(authService.login).toHaveBeenCalledWith(dto);
      expect(result).toEqual(tokensFixture);
    });

    it('should propagate errors from authService.login', async () => {
      authService.login.mockRejectedValue(new Error('Auth Service Error: network down'));

      await expect(
        controller.login({ email: 'a@b.com', password: 'bad' } as LoginDto),
      ).rejects.toThrow('Auth Service Error: network down');
    });
  });

  describe('signup', () => {
    it('should delegate to authService.signup and return its result', async () => {
      authService.signup.mockResolvedValue(tokensFixture);
      const dto = { email: 'a@b.com', password: 'secret' } as CreateUserDto;

      const result = await controller.signup(dto);

      expect(authService.signup).toHaveBeenCalledWith(dto);
      expect(result).toEqual(tokensFixture);
    });

    it('should propagate errors from authService.signup', async () => {
      authService.signup.mockRejectedValue(new Error('conflict'));

      await expect(
        controller.signup({ email: 'a@b.com', password: 'secret' } as CreateUserDto),
      ).rejects.toThrow('conflict');
    });
  });

  describe('refreshTokens', () => {
    it('should delegate to authService.refreshTokens and return its result', async () => {
      authService.refreshTokens.mockResolvedValue(tokensFixture);
      const dto = { refreshToken: 'old-refresh' } as RefreshTokensDto;

      const result = await controller.refreshTokens(dto);

      expect(authService.refreshTokens).toHaveBeenCalledWith(dto);
      expect(result).toEqual(tokensFixture);
    });

    it('should propagate errors from authService.refreshTokens', async () => {
      authService.refreshTokens.mockRejectedValue(new Error('expired'));

      await expect(
        controller.refreshTokens({ refreshToken: 'old-refresh' } as RefreshTokensDto),
      ).rejects.toThrow('expired');
    });
  });

  describe('logout', () => {
    it('should delegate to authService.logout and return its result', async () => {
      authService.logout.mockResolvedValue(undefined);
      const dto = { refreshToken: 'refresh' } as RefreshTokensDto;

      const result = await controller.logout(dto);

      expect(authService.logout).toHaveBeenCalledWith(dto);
      expect(result).toBeUndefined();
    });

    it('should propagate errors from authService.logout', async () => {
      authService.logout.mockRejectedValue(new Error('redis down'));

      await expect(
        controller.logout({ refreshToken: 'refresh' } as RefreshTokensDto),
      ).rejects.toThrow('redis down');
    });
  });

  describe('googleAuth', () => {
    it('should be a no-op (guard handles the flow)', () => {
      // The method body is empty; the GoogleAuthGuard initiates the redirect.
      expect(controller.googleAuth()).toBeUndefined();
    });
  });

  describe('googleAuthCallback', () => {
    it('should read req.user and delegate to authService.googleLogin', async () => {
      authService.googleLogin.mockResolvedValue(tokensFixture);
      const req = createRequestMock(googleUserFixture);

      const result = await controller.googleAuthCallback(req);

      expect(authService.googleLogin).toHaveBeenCalledWith(googleUserFixture);
      expect(result).toEqual(tokensFixture);
    });

    it('should pass undefined when req.user is missing', async () => {
      authService.googleLogin.mockResolvedValue(tokensFixture);
      const req = createRequestMock();

      await controller.googleAuthCallback(req);

      expect(authService.googleLogin).toHaveBeenCalledWith(undefined);
    });

    it('should propagate errors from authService.googleLogin', async () => {
      authService.googleLogin.mockRejectedValue(new Error('google fail'));
      const req = createRequestMock(googleUserFixture);

      await expect(controller.googleAuthCallback(req)).rejects.toThrow('google fail');
    });
  });
});