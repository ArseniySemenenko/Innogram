import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TokensService } from './tokens/tokens.service.js';
import { UsersService } from '../users/users.service.js';
import { SessionsService } from './sessions/sessions.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';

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
    },
  };

  const mockTokensService = {
    generateTokens: vi.fn(),
    verifyAccessToken: vi.fn(),
    verifyRefreshToken: vi.fn(),
  };

  const mockUsersService = {
    create: vi.fn(),
  };

  const mockSessionsService = {
    createSession: vi.fn(),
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
          provide: TokensService,
          useValue: mockTokensService,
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
});