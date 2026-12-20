import { describe, it, expect, vi, beforeEach } from 'vitest';
import { of, throwError } from 'rxjs';
import { HttpException } from '@nestjs/common';
import { AxiosError } from 'axios';

import { AuthService } from './auth.service.js';
import { HttpService } from '@nestjs/axios';
import type { LoginDto } from './dto/login.dto.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import type { TokensDto } from './dto/tokens.dto.js';

const tokensFixture: TokensDto = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
} as TokensDto;

// Builds a minimal AxiosError instance for the catch branches.
function createAxiosError(message = 'boom') {
  return new AxiosError(message);
}

describe('AuthService', () => {
  let service: AuthService;
  let httpService: {
    post: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    httpService = {
      post: vi.fn(),
      get: vi.fn(),
    };

    service = new AuthService(httpService as unknown as HttpService);
  });

  describe('login', () => {
    it('should POST /internal/auth/login and return the tokens', async () => {
      httpService.post.mockReturnValue(of({ data: tokensFixture }));
      const dto = { email: 'a@b.com', password: 'secret' } as LoginDto;

      const result = await service.login(dto);

      expect(httpService.post).toHaveBeenCalledWith('/internal/auth/login', dto);
      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      });
    });

    it('should wrap AxiosError into a generic Error with a prefixed message', async () => {
      httpService.post.mockReturnValue(throwError(() => createAxiosError('network down')));

      await expect(
        service.login({ email: 'a@b.com', password: 'secret' } as LoginDto),
      ).rejects.toThrow('Auth Service Error: network down');
    });

    it('should rethrow non-Axios errors as-is', async () => {
      const original = new Error('unexpected');
      httpService.post.mockReturnValue(throwError(() => original));

      await expect(
        service.login({ email: 'a@b.com', password: 'secret' } as LoginDto),
      ).rejects.toBe(original);
    });
  });

  describe('signup', () => {
    it('should POST /internal/auth/signup and return the tokens', async () => {
      httpService.post.mockReturnValue(of({ data: tokensFixture }));
      const dto = { email: 'a@b.com', password: 'secret' } as CreateUserDto;

      const result = await service.signup(dto);

      expect(httpService.post).toHaveBeenCalledWith('/internal/auth/signup', dto);
      expect(result).toEqual(tokensFixture);
    });

    it('should wrap AxiosError into a generic Error', async () => {
      httpService.post.mockReturnValue(throwError(() => createAxiosError('conflict')));

      await expect(
        service.signup({ email: 'a@b.com', password: 'secret' } as CreateUserDto),
      ).rejects.toThrow('Auth Service Error: conflict');
    });

    it('should rethrow non-Axios errors as-is', async () => {
      const original = new Error('unexpected');
      httpService.post.mockReturnValue(throwError(() => original));

      await expect(
        service.signup({ email: 'a@b.com', password: 'secret' } as CreateUserDto),
      ).rejects.toBe(original);
    });
  });

  describe('refreshTokens', () => {
    it('should POST /internal/auth/refreshTokens and return the tokens', async () => {
      httpService.post.mockReturnValue(of({ data: tokensFixture }));
      const dto = { refreshToken: 'old-refresh' } as RefreshTokensDto;

      const result = await service.refreshTokens(dto);

      expect(httpService.post).toHaveBeenCalledWith(
        '/internal/auth/refreshTokens',
        dto,
      );
      expect(result).toEqual(tokensFixture);
    });

    it('should wrap AxiosError into a generic Error', async () => {
      httpService.post.mockReturnValue(throwError(() => createAxiosError('expired')));

      await expect(
        service.refreshTokens({ refreshToken: 'old-refresh' } as RefreshTokensDto),
      ).rejects.toThrow('Auth Service Error: expired');
    });

    it('should rethrow non-Axios errors as-is', async () => {
      const original = new Error('unexpected');
      httpService.post.mockReturnValue(throwError(() => original));

      await expect(
        service.refreshTokens({ refreshToken: 'old-refresh' } as RefreshTokensDto),
      ).rejects.toBe(original);
    });
  });

  describe('logout', () => {
    it('should POST /internal/auth/logout and return the response data', async () => {
      httpService.post.mockReturnValue(of({ data: { ok: true } }));
      const dto = { refreshToken: 'refresh' } as RefreshTokensDto;

      const result = await service.logout(dto);

      expect(httpService.post).toHaveBeenCalledWith('/internal/auth/logout', dto);
      expect(result).toEqual({ ok: true });
    });

    it('should wrap AxiosError into a generic Error', async () => {
      httpService.post.mockReturnValue(throwError(() => createAxiosError('redis down')));

      await expect(
        service.logout({ refreshToken: 'refresh' } as RefreshTokensDto),
      ).rejects.toThrow('Auth Service Error: redis down');
    });

    it('should rethrow non-Axios errors as-is', async () => {
      const original = new Error('unexpected');
      httpService.post.mockReturnValue(throwError(() => original));

      await expect(
        service.logout({ refreshToken: 'refresh' } as RefreshTokensDto),
      ).rejects.toBe(original);
    });
  });

  describe('googleAuth', () => {
    it('should GET /internal/auth/google with maxRedirects: 0 and return the location header', async () => {
      httpService.get.mockReturnValue(
        of({
          status: 302,
          data: null,
          headers: { location: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' },
        }),
      );

      const url = await service.googleAuth();

      expect(httpService.get).toHaveBeenCalledWith('/internal/auth/google', {
        maxRedirects: 0,
      });
      expect(url).toBe('https://accounts.google.com/o/oauth2/v2/auth?x=1');
    });

    it('should throw HttpException with the response data and status when status >= 400', async () => {
      httpService.get.mockReturnValue(
        of({
          status: 502,
          data: { message: 'Google provider error' },
          headers: {},
        }),
      );

      await expect(service.googleAuth()).rejects.toMatchObject({
        // HttpException stores status in the response object
        response: { message: 'Google provider error' },
        status: 502,
      });
    });

    it('should throw HttpException 502 when the location header is missing', async () => {
      httpService.get.mockReturnValue(
        of({
          status: 302,
          data: null,
          headers: {},
        }),
      );

      await expect(service.googleAuth()).rejects.toBeInstanceOf(HttpException);
      await expect(service.googleAuth()).rejects.toMatchObject({
        response: 'Google auth URL missing',
        status: 502,
      });
    });

    it('should propagate errors from firstValueFrom as-is', async () => {
      const original = createAxiosError('network down');
      httpService.get.mockReturnValue(throwError(() => original));

      await expect(service.googleAuth()).rejects.toBe(original);
    });
  });

  describe('googleCallback', () => {
    it('should GET /internal/auth/google/callback with the query string and return the tokens', async () => {
      httpService.get.mockReturnValue(
        of({
          status: 200,
          data: tokensFixture,
          headers: {},
        }),
      );

      const result = await service.googleCallback('?code=abc&state=xyz');

      expect(httpService.get).toHaveBeenCalledWith(
        '/internal/auth/google/callback?code=abc&state=xyz',
      );
      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      });
    });

    it('should work when the query string is empty', async () => {
      httpService.get.mockReturnValue(
        of({
          status: 200,
          data: tokensFixture,
          headers: {},
        }),
      );

      const result = await service.googleCallback('');

      expect(httpService.get).toHaveBeenCalledWith('/internal/auth/google/callback');
      expect(result).toEqual(tokensFixture);
    });

    it('should throw HttpException with the response data and status when status >= 400', async () => {
      httpService.get.mockReturnValue(
        of({
          status: 400,
          data: { message: 'invalid code' },
          headers: {},
        }),
      );

      await expect(service.googleCallback('?code=bad')).rejects.toMatchObject({
        response: { message: 'invalid code' },
        status: 400,
      });
    });

    it('should propagate errors from firstValueFrom as-is', async () => {
      const original = createAxiosError('network down');
      httpService.get.mockReturnValue(throwError(() => original));

      await expect(service.googleCallback('?code=abc')).rejects.toBe(original);
    });
  });
});