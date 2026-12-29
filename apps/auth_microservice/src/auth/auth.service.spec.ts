import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';

// Mock bcrypt so bcrypt.compare is controllable.
vi.mock('bcrypt', () => ({
  compare: vi.fn(),
}));

import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import { SessionsService } from './sessions/sessions.service.js';
import type { LoginDto } from './dto/login.dto.js';
import type { CreateUserDto } from '../users/dto/create-user.dto.js';
import type { RefreshTokensDto } from './dto/refresh-tokens.dto.js';

const tokensFixture = { accessToken: 'access', refreshToken: 'refresh' };

describe('AuthService', () => {
  let service: AuthService;
  let prisma: { user: { findUnique: ReturnType<typeof vi.fn> } };
  let users: { create: ReturnType<typeof vi.fn> };
  let sessions: {
    createSession: ReturnType<typeof vi.fn>;
    removeSession: ReturnType<typeof vi.fn>;
    refreshSession: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = { user: { findUnique: vi.fn() } };
    users = { create: vi.fn() };
    sessions = {
      createSession: vi.fn(),
      removeSession: vi.fn(),
      refreshSession: vi.fn(),
    };

    service = new AuthService(
      prisma as unknown as PrismaService,
      users as unknown as UsersService,
      sessions as unknown as SessionsService,
    );
  });

  describe('login', () => {
    it('should normalize email, verify password and create a session', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id',
        passwordHash: 'hashed',
      });
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      sessions.createSession.mockResolvedValue(tokensFixture);

      const result = await service.login({
        email: '  A@B.COM  ',
        password: 'secret',
      } as LoginDto);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'a@b.com' },
        select: { id: true, passwordHash: true },
      });
      expect(bcrypt.compare).toHaveBeenCalledWith('secret', 'hashed');
      expect(sessions.createSession).toHaveBeenCalledWith('user-id', 'a@b.com');
      expect(result).toEqual(tokensFixture);
    });

    it('should throw UnauthorizedException when user is not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'a@b.com', password: 'secret' } as LoginDto),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(bcrypt.compare).not.toHaveBeenCalled();
      expect(sessions.createSession).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when user has no passwordHash (e.g. google-only account)', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id',
        passwordHash: null,
      });

      await expect(
        service.login({ email: 'a@b.com', password: 'secret' } as LoginDto),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(bcrypt.compare).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when password does not match', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id',
        passwordHash: 'hashed',
      });
      vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

      await expect(
        service.login({ email: 'a@b.com', password: 'wrong' } as LoginDto),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(sessions.createSession).not.toHaveBeenCalled();
    });

    it('should propagate errors from sessions.createSession', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-id',
        passwordHash: 'hashed',
      });
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      sessions.createSession.mockRejectedValue(new Error('session fail'));

      await expect(
        service.login({ email: 'a@b.com', password: 'secret' } as LoginDto),
      ).rejects.toThrow('session fail');
    });
  });

  describe('signup', () => {
    it('should create a user and a session, then return the tokens', async () => {
      users.create.mockResolvedValue({
        id: 'new-user-id',
        email: 'a@b.com',
      });
      sessions.createSession.mockResolvedValue(tokensFixture);

      const dto = { email: 'a@b.com', password: 'secret' } as CreateUserDto;
      const result = await service.signup(dto);

      expect(users.create).toHaveBeenCalledWith(dto);
      expect(sessions.createSession).toHaveBeenCalledWith('new-user-id', 'a@b.com');
      expect(result).toEqual(tokensFixture);
    });

    it('should propagate errors from users.create and not create a session', async () => {
      users.create.mockRejectedValue(new Error('conflict'));

      await expect(
        service.signup({ email: 'a@b.com', password: 'secret' } as CreateUserDto),
      ).rejects.toThrow('conflict');
      expect(sessions.createSession).not.toHaveBeenCalled();
    });

    it('should propagate errors from sessions.createSession', async () => {
      users.create.mockResolvedValue({ id: 'new-user-id', email: 'a@b.com' });
      sessions.createSession.mockRejectedValue(new Error('session fail'));

      await expect(
        service.signup({ email: 'a@b.com', password: 'secret' } as CreateUserDto),
      ).rejects.toThrow('session fail');
    });
  });

  describe('logout', () => {
    it('should delegate to sessions.removeSession', async () => {
      const dto = { refreshToken: 'refresh' } as RefreshTokensDto;
      sessions.removeSession.mockResolvedValue(true);

      const result = await service.logout(dto);

      expect(sessions.removeSession).toHaveBeenCalledWith(dto);
      expect(result).toBe(true);
    });

    it('should propagate errors from sessions.removeSession', async () => {
      sessions.removeSession.mockRejectedValue(new Error('redis down'));

      await expect(
        service.logout({ refreshToken: 'refresh' } as RefreshTokensDto),
      ).rejects.toThrow('redis down');
    });
  });

  describe('refreshTokens', () => {
    it('should delegate to sessions.refreshSession', async () => {
      const dto = { refreshToken: 'refresh' } as RefreshTokensDto;
      sessions.refreshSession.mockResolvedValue(tokensFixture);

      const result = await service.refreshTokens(dto);

      expect(sessions.refreshSession).toHaveBeenCalledWith(dto);
      expect(result).toEqual(tokensFixture);
    });

    it('should propagate errors from sessions.refreshSession', async () => {
      sessions.refreshSession.mockRejectedValue(new UnauthorizedException());

      await expect(
        service.refreshTokens({ refreshToken: 'bad' } as RefreshTokensDto),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});