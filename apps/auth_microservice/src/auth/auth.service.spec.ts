import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import type { Profile } from 'passport-google-oauth20';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import { SessionsService } from './sessions/sessions.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import { ValidateAccessTokenDto } from './dto/validate-access-token.dto.js';
import { GoogleUserDto } from './dto/google-user.dto.js';

vi.mock('bcrypt', () => ({
  compare: vi.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let prisma: PrismaService;
  let usersService: UsersService;
  let sessionsService: SessionsService;

  const mockTokens = {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  };

  const mockPrismaService = {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    account: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  };

  const mockUsersService = {
    create: vi.fn(),
  };

  const mockSessionsService = {
    validateSession: vi.fn(),
    createSession: vi.fn(),
    removeSession: vi.fn(),
    refreshSession: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
        {
          provide: SessionsService,
          useValue: mockSessionsService,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get<PrismaService>(PrismaService);
    usersService = module.get<UsersService>(UsersService);
    sessionsService = module.get<SessionsService>(SessionsService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validateSession', () => {
    const dto: ValidateAccessTokenDto = {
      accessToken: 'valid-access-token',
    };

    const mockValidUser = {
      id: 'user-uuid-123',
      email: 'shelby123@mail.com',
    };

    it('should delegate accessToken validation to sessionsService', async () => {
      mockSessionsService.validateSession.mockResolvedValue(mockValidUser);

      const result = await service.validateSession(dto);

      expect(sessionsService.validateSession).toHaveBeenCalledTimes(1);
      expect(sessionsService.validateSession).toHaveBeenCalledWith('valid-access-token');
      expect(result).toEqual(mockValidUser);
    });

    it('should propagate UnauthorizedException from sessionsService', async () => {
      mockSessionsService.validateSession.mockRejectedValue(
        new UnauthorizedException('Invalid or expired token'),
      );

      await expect(service.validateSession(dto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('login', () => {
    const loginDto: LoginDto = {
      email: '  SHELBY123@Mail.COM  ',
      password: 'Password123!',
    };

    const mockStoredUser = {
      id: 'user-uuid-123',
      passwordHash: 'hashed-password-123',
    };

    it('should normalize email, verify password, create session, and return tokens', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockStoredUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      mockSessionsService.createSession.mockResolvedValue(mockTokens);

      const result = await service.login(loginDto);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'shelby123@mail.com' },
        select: {
          id: true,
          passwordHash: true,
        },
      });
      expect(bcrypt.compare).toHaveBeenCalledWith('Password123!', 'hashed-password-123');
      expect(sessionsService.createSession).toHaveBeenCalledWith(
        'user-uuid-123',
        'shelby123@mail.com',
      );
      expect(result).toEqual(mockTokens);
    });

    it('should throw UnauthorizedException when user is not found', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
      expect(bcrypt.compare).not.toHaveBeenCalled();
      expect(sessionsService.createSession).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when user has no passwordHash (OAuth-only user)', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'user-uuid-123',
        passwordHash: null,
      });

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
      expect(bcrypt.compare).not.toHaveBeenCalled();
      expect(sessionsService.createSession).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when password does not match', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockStoredUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
      expect(bcrypt.compare).toHaveBeenCalledWith('Password123!', 'hashed-password-123');
      expect(sessionsService.createSession).not.toHaveBeenCalled();
    });

    it('should propagate errors if session creation fails', async () => {
      const sessionError = new Error('Redis unavailable');
      mockPrismaService.user.findUnique.mockResolvedValue(mockStoredUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      mockSessionsService.createSession.mockRejectedValue(sessionError);

      await expect(service.login(loginDto)).rejects.toThrow(sessionError);
    });
  });

  describe('signup', () => {
    const signupDto: CreateUserDto = {
      name: 'Tomas Shelby',
      email: 'shelby123@mail.com',
      phone: '+375259217460',
      password: 'Password123!',
    };

    const createdUser = {
      id: 'user-uuid-123',
      name: 'Tomas Shelby',
      email: 'shelby123@mail.com',
      phone: '+375259217460',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    it('should create user, create session, and return tokens', async () => {
      mockUsersService.create.mockResolvedValue(createdUser);
      mockSessionsService.createSession.mockResolvedValue(mockTokens);

      const result = await service.signup(signupDto);

      expect(usersService.create).toHaveBeenCalledTimes(1);
      expect(usersService.create).toHaveBeenCalledWith(signupDto);
      expect(sessionsService.createSession).toHaveBeenCalledTimes(1);
      expect(sessionsService.createSession).toHaveBeenCalledWith(
        createdUser.id,
        createdUser.email,
      );
      expect(result).toEqual(mockTokens);
    });

    it('should propagate error and not create session if user creation fails', async () => {
      const conflictError = new ConflictException('User already exists');
      mockUsersService.create.mockRejectedValue(conflictError);

      await expect(service.signup(signupDto)).rejects.toThrow(conflictError);
      expect(sessionsService.createSession).not.toHaveBeenCalled();
    });

    it('should propagate error if session creation fails after user creation', async () => {
      const sessionError = new Error('Redis failure');
      mockUsersService.create.mockResolvedValue(createdUser);
      mockSessionsService.createSession.mockRejectedValue(sessionError);

      await expect(service.signup(signupDto)).rejects.toThrow(sessionError);
    });
  });

  describe('logout', () => {
    const dto: RefreshTokensDto = {
      refreshToken: 'valid-refresh-token',
    };

    it('should delegate logout to sessionsService.removeSession', async () => {
      mockSessionsService.removeSession.mockResolvedValue(undefined);

      const result = await service.logout(dto);

      expect(sessionsService.removeSession).toHaveBeenCalledTimes(1);
      expect(sessionsService.removeSession).toHaveBeenCalledWith(dto);
      expect(result).toBeUndefined();
    });
  });

  describe('refreshTokens', () => {
    const dto: RefreshTokensDto = {
      refreshToken: 'valid-refresh-token',
    };

    it('should delegate token refresh to sessionsService.refreshSession', async () => {
      mockSessionsService.refreshSession.mockResolvedValue(mockTokens);

      const result = await service.refreshTokens(dto);

      expect(sessionsService.refreshSession).toHaveBeenCalledTimes(1);
      expect(sessionsService.refreshSession).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockTokens);
    });
  });

  describe('googleLogin', () => {
    const googleUser: GoogleUserDto = {
      id: 'user-uuid-123',
      name: 'Tomas Shelby',
      email: 'shelby123@mail.com',
    };

    it('should create a session and return tokens for Google user', async () => {
      mockSessionsService.createSession.mockResolvedValue(mockTokens);

      const result = await service.googleLogin(googleUser);

      expect(sessionsService.createSession).toHaveBeenCalledTimes(1);
      expect(sessionsService.createSession).toHaveBeenCalledWith(
        googleUser.id,
        googleUser.email,
      );
      expect(result).toEqual(mockTokens);
    });
  });

  describe('handleOAuth', () => {
    const baseProfile = {
      id: 'google-account-id-123',
      displayName: '  Tomas Shelby  ',
      emails: [{ value: '  SHELBY123@Mail.COM  ', verified: true }],
    } as Profile;

    it('should throw UnauthorizedException when Google profile has no email', async () => {
      const profileWithoutEmail = {
        ...baseProfile,
        emails: [],
      } as Profile;

      await expect(service.handleOAuth(profileWithoutEmail)).rejects.toThrow(
        new UnauthorizedException('Google account has no email'),
      );
    });

    it('should throw UnauthorizedException when Google email is not verified', async () => {
      const unverifiedProfile = {
        ...baseProfile,
        emails: [{ value: 'shelby123@mail.com', verified: false }],
      } as Profile;

      await expect(service.handleOAuth(unverifiedProfile)).rejects.toThrow(
        new UnauthorizedException('Google account is not verified'),
      );
    });

    it('should return existing user when Google account already exists', async () => {
      mockPrismaService.account.findUnique.mockResolvedValue({
        userId: 'user-uuid-123',
        user: {
          email: 'shelby123@mail.com',
          name: 'Tomas Shelby',
        },
      });

      const result = await service.handleOAuth(baseProfile);

      expect(prisma.account.findUnique).toHaveBeenCalledWith({
        where: {
          providerAccountId_providerName: {
            providerAccountId: 'google-account-id-123',
            providerName: 'google',
          },
        },
        include: { user: true },
      });
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(result).toEqual({
        id: 'user-uuid-123',
        email: 'shelby123@mail.com',
        name: 'Tomas Shelby',
      });
    });

    it('should link Google account to existing user found by email', async () => {
      mockPrismaService.account.findUnique.mockResolvedValue(null);
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'existing-user-id',
        email: 'shelby123@mail.com',
        name: 'Existing Tomas',
      });
      mockPrismaService.account.create.mockResolvedValue({});

      const result = await service.handleOAuth(baseProfile);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'shelby123@mail.com' },
      });
      expect(prisma.account.create).toHaveBeenCalledWith({
        data: {
          userId: 'existing-user-id',
          providerName: 'google',
          providerAccountId: 'google-account-id-123',
        },
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(result).toEqual({
        id: 'existing-user-id',
        email: 'shelby123@mail.com',
        name: 'Existing Tomas',
      });
    });

    it('should create a new user with linked Google account if neither exists', async () => {
      const createdUser = {
        id: 'new-user-id',
        email: 'shelby123@mail.com',
        name: 'Tomas Shelby',
      };
      mockPrismaService.account.findUnique.mockResolvedValue(null);
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockResolvedValue(createdUser);

      const result = await service.handleOAuth(baseProfile);

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: 'Tomas Shelby',
          email: 'shelby123@mail.com',
          accounts: {
            create: {
              providerName: 'google',
              providerAccountId: 'google-account-id-123',
            },
          },
        },
        select: {
          id: true,
          email: true,
          name: true,
        },
      });
      expect(result).toEqual(createdUser);
    });

    it('should fallback to email prefix as name when displayName is empty', async () => {
      const profileWithoutName = {
        ...baseProfile,
        displayName: '   ',
      } as Profile;
      mockPrismaService.account.findUnique.mockResolvedValue(null);
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockResolvedValue({
        id: 'new-user-id',
        email: 'shelby123@mail.com',
        name: 'shelby123',
      });

      const result = await service.handleOAuth(profileWithoutName);

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: 'shelby123',
          }),
        }),
      );
      expect(result.name).toBe('shelby123');
    });
  });
});