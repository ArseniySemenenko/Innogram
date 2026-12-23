import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { HttpException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { AxiosError, AxiosResponse } from 'axios';
import { of, throwError } from 'rxjs';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import { ValidateAccessTokenDto } from './dto/validate-access-token.dto.js';

describe('AuthService', () => {
  let service: AuthService;
  let httpService: HttpService;

  const mockTokens = {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  };

  const mockHttpService = {
    post: vi.fn(),
    get: vi.fn(),
  };

  const createAxiosResponse = <T>(
    data: T,
    status = 200,
    headers: Record<string, string> = {},
  ): AxiosResponse<T> =>
    ({
      data,
      status,
      statusText: 'OK',
      headers,
      config: {} as AxiosResponse['config'],
    }) as AxiosResponse<T>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: HttpService,
          useValue: mockHttpService,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    httpService = module.get<HttpService>(HttpService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validateSession', () => {
    const dto: ValidateAccessTokenDto = { accessToken: 'valid-access-token' };
    const validUser = { userId: 'user-uuid-123', email: 'shelby123@mail.com' };

    it('should post to /internal/auth/validate and return wrapped data', async () => {
      mockHttpService.post.mockReturnValue(of(createAxiosResponse(validUser)));

      const result = await service.validateSession(dto);

      expect(httpService.post).toHaveBeenCalledWith('/internal/auth/validate', dto);
      expect(result).toEqual({ data: validUser });
    });

    it('should wrap AxiosError into Error with Auth Service Error prefix', async () => {
      mockHttpService.post.mockReturnValue(
        throwError(() => new AxiosError('Request failed with status code 401')),
      );

      await expect(service.validateSession(dto)).rejects.toThrow(
        'Auth Service Error: Request failed with status code 401',
      );
    });

    it('should rethrow non-Axios errors as is', async () => {
      const genericError = new Error('Unexpected failure');
      mockHttpService.post.mockReturnValue(throwError(() => genericError));

      await expect(service.validateSession(dto)).rejects.toThrow(genericError);
    });
  });

  describe('login', () => {
    const dto: LoginDto = {
      email: 'shelby123@mail.com',
      password: 'Password123!',
    };

    it('should post to /internal/auth/login and return tokens', async () => {
      mockHttpService.post.mockReturnValue(of(createAxiosResponse(mockTokens)));

      const result = await service.login(dto);

      expect(httpService.post).toHaveBeenCalledWith('/internal/auth/login', dto);
      expect(result).toEqual(mockTokens);
    });

    it('should wrap AxiosError into Error with Auth Service Error prefix', async () => {
      mockHttpService.post.mockReturnValue(
        throwError(() => new AxiosError('Request failed with status code 401')),
      );

      await expect(service.login(dto)).rejects.toThrow(
        'Auth Service Error: Request failed with status code 401',
      );
    });

    it('should rethrow non-Axios errors as is', async () => {
      const genericError = new Error('Network down');
      mockHttpService.post.mockReturnValue(throwError(() => genericError));

      await expect(service.login(dto)).rejects.toThrow(genericError);
    });
  });

  describe('signup', () => {
    const dto: CreateUserDto = {
      name: 'Tomas Shelby',
      email: 'shelby123@mail.com',
      phone: '+375259217460',
      password: 'Password123!',
    };

    it('should post to /internal/auth/signup and return tokens', async () => {
      mockHttpService.post.mockReturnValue(of(createAxiosResponse(mockTokens)));

      const result = await service.signup(dto);

      expect(httpService.post).toHaveBeenCalledWith('/internal/auth/signup', dto);
      expect(result).toEqual(mockTokens);
    });

    it('should wrap AxiosError into Error with Auth Service Error prefix', async () => {
      mockHttpService.post.mockReturnValue(
        throwError(() => new AxiosError('Request failed with status code 409')),
      );

      await expect(service.signup(dto)).rejects.toThrow(
        'Auth Service Error: Request failed with status code 409',
      );
    });

    it('should rethrow non-Axios errors as is', async () => {
      const genericError = new Error('Unexpected failure');
      mockHttpService.post.mockReturnValue(throwError(() => genericError));

      await expect(service.signup(dto)).rejects.toThrow(genericError);
    });
  });

  describe('refreshTokens', () => {
    const dto: RefreshTokensDto = { refreshToken: 'valid-refresh-token' };

    it('should post to /internal/auth/refreshTokens and return tokens', async () => {
      mockHttpService.post.mockReturnValue(of(createAxiosResponse(mockTokens)));

      const result = await service.refreshTokens(dto);

      expect(httpService.post).toHaveBeenCalledWith('/internal/auth/refreshTokens', dto);
      expect(result).toEqual(mockTokens);
    });

    it('should wrap AxiosError into Error with Auth Service Error prefix', async () => {
      mockHttpService.post.mockReturnValue(
        throwError(() => new AxiosError('Request failed with status code 401')),
      );

      await expect(service.refreshTokens(dto)).rejects.toThrow(
        'Auth Service Error: Request failed with status code 401',
      );
    });

    it('should rethrow non-Axios errors as is', async () => {
      const genericError = new Error('Unexpected failure');
      mockHttpService.post.mockReturnValue(throwError(() => genericError));

      await expect(service.refreshTokens(dto)).rejects.toThrow(genericError);
    });
  });

  describe('logout', () => {
    const dto: RefreshTokensDto = { refreshToken: 'valid-refresh-token' };

    it('should post to /internal/auth/logout and return response data', async () => {
      mockHttpService.post.mockReturnValue(of(createAxiosResponse(undefined, 204)));

      const result = await service.logout(dto);

      expect(httpService.post).toHaveBeenCalledWith('/internal/auth/logout', dto);
      expect(result).toBeUndefined();
    });

    it('should wrap AxiosError into Error with Auth Service Error prefix', async () => {
      mockHttpService.post.mockReturnValue(
        throwError(() => new AxiosError('Request failed with status code 401')),
      );

      await expect(service.logout(dto)).rejects.toThrow(
        'Auth Service Error: Request failed with status code 401',
      );
    });

    it('should rethrow non-Axios errors as is', async () => {
      const genericError = new Error('Unexpected failure');
      mockHttpService.post.mockReturnValue(throwError(() => genericError));

      await expect(service.logout(dto)).rejects.toThrow(genericError);
    });
  });

  describe('googleAuth', () => {
    const googleUrl = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=123';

    it('should request /internal/auth/google with maxRedirects: 0 and return location header', async () => {
      mockHttpService.get.mockReturnValue(
        of(createAxiosResponse(null, 302, { location: googleUrl })),
      );

      const result = await service.googleAuth();

      expect(httpService.get).toHaveBeenCalledWith('/internal/auth/google', {
        maxRedirects: 0,
      });
      expect(result).toBe(googleUrl);
    });

    it('should throw HttpException when status is >= 400', async () => {
      mockHttpService.get.mockReturnValue(
        of(createAxiosResponse({ message: 'Bad Request' }, 400)),
      );

      await expect(service.googleAuth()).rejects.toThrow(
        new HttpException({ message: 'Bad Request' }, 400),
      );
    });

    it('should throw 502 HttpException when location header is missing', async () => {
      mockHttpService.get.mockReturnValue(of(createAxiosResponse(null, 302, {})));

      await expect(service.googleAuth()).rejects.toThrow(
        new HttpException('Google auth URL missing', 502),
      );
    });
  });

  describe('googleCallback', () => {
    const query = '?code=abc123&state=xyz';

    it('should request /internal/auth/google/callback with query and return tokens', async () => {
      mockHttpService.get.mockReturnValue(of(createAxiosResponse(mockTokens, 200)));

      const result = await service.googleCallback(query);

      expect(httpService.get).toHaveBeenCalledWith(`/internal/auth/google/callback${query}`);
      expect(result).toEqual(mockTokens);
    });

    it('should throw HttpException when status is >= 400', async () => {
      mockHttpService.get.mockReturnValue(
        of(createAxiosResponse({ message: 'OAuth error' }, 502)),
      );

      await expect(service.googleCallback(query)).rejects.toThrow(
        new HttpException({ message: 'OAuth error' }, 502),
      );
    });
  });
});