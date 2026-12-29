import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { Profile } from 'passport-google-oauth20';

import { OauthGoogleService } from './oauth-google.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { GoogleUserDto } from '../dto/google-user.dto.js';

// Builds a minimal Google profile for handleOAuth tests.
function createProfile(overrides: Partial<{
  id: string;
  displayName: string;
  emails: Array<{ value: string; verified?: boolean }>;
}> = {}): Profile {
  return {
    id: overrides.id ?? 'google-id',
    displayName: overrides.displayName ?? 'Google User',
    emails: overrides.emails ?? [{ value: 'g@b.com', verified: true }],
  } as unknown as Profile;
}

describe('OauthGoogleService', () => {
  let service: OauthGoogleService;
  let sessions: { createSession: ReturnType<typeof vi.fn> };
  let prisma: {
    account: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    sessions = { createSession: vi.fn() };
    prisma = {
      account: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
    };

    service = new OauthGoogleService(
      sessions as unknown as SessionsService,
      prisma as unknown as PrismaService,
    );
  });

  describe('googleLogin', () => {
    it('should create a session and return the tokens', async () => {
      const tokens = { accessToken: 'access', refreshToken: 'refresh' };
      sessions.createSession.mockResolvedValue(tokens);
      const user: GoogleUserDto = {
        id: 'user-id',
        email: 'g@b.com',
        name: 'G User',
      };

      const result = await service.googleLogin(user);

      expect(sessions.createSession).toHaveBeenCalledWith('user-id', 'g@b.com');
      expect(result).toEqual(tokens);
    });

    it('should propagate errors from sessions.createSession', async () => {
      sessions.createSession.mockRejectedValue(new Error('session fail'));
      const user: GoogleUserDto = {
        id: 'user-id',
        email: 'g@b.com',
        name: 'G User',
      };

      await expect(service.googleLogin(user)).rejects.toThrow('session fail');
    });
  });

  describe('handleOAuth', () => {
    it('should throw UnauthorizedException when email is missing', async () => {
      const profile = createProfile({ emails: [] });

      await expect(service.handleOAuth(profile)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.handleOAuth(profile)).rejects.toThrow(
        'Google account has no email',
      );
    });

    it('should throw UnauthorizedException when email is not verified', async () => {
      const profile = createProfile({
        emails: [{ value: 'g@b.com', verified: false }],
      });

      await expect(service.handleOAuth(profile)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.handleOAuth(profile)).rejects.toThrow(
        'Google account is not verified',
      );
    });

    it('should normalize email: trim and lowercase', async () => {
      const profile = createProfile({
        emails: [{ value: '  G@B.COM  ', verified: true }],
      });
      prisma.account.findUnique.mockResolvedValue({
        userId: 'user-id',
        user: { id: 'user-id', email: 'g@b.com', name: 'G User' },
      });

      await service.handleOAuth(profile);

      expect(prisma.account.findUnique).toHaveBeenCalledWith({
        where: {
          providerAccountId_providerName: {
            providerAccountId: 'google-id',
            providerName: 'google',
          },
        },
        include: { user: true },
      });
    });

    it('should return the existing account user when the google account already exists', async () => {
      const profile = createProfile();
      prisma.account.findUnique.mockResolvedValue({
        userId: 'user-id',
        user: { id: 'user-id', email: 'g@b.com', name: 'G User' },
      });

      const result = await service.handleOAuth(profile);

      expect(result).toEqual({
        id: 'user-id',
        email: 'g@b.com',
        name: 'G User',
      });
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('should link the google account to an existing user found by email', async () => {
      const profile = createProfile();
      prisma.account.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue({
        id: 'existing-user-id',
        email: 'g@b.com',
        name: 'Existing User',
      });
      prisma.account.create.mockResolvedValue({});

      const result = await service.handleOAuth(profile);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'g@b.com' },
      });
      expect(prisma.account.create).toHaveBeenCalledWith({
        data: {
          userId: 'existing-user-id',
          providerName: 'google',
          providerAccountId: 'google-id',
        },
      });
      expect(result).toEqual({
        id: 'existing-user-id',
        email: 'g@b.com',
        name: 'Existing User',
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('should create a new user with a linked google account when nothing exists', async () => {
      const profile = createProfile({
        id: 'new-google-id',
        displayName: 'New User',
        emails: [{ value: 'new@b.com', verified: true }],
      });
      prisma.account.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'new-user-id',
        email: 'new@b.com',
        name: 'New User',
      });

      const result = await service.handleOAuth(profile);

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: 'New User',
          email: 'new@b.com',
          accounts: {
            create: {
              providerName: 'google',
              providerAccountId: 'new-google-id',
            },
          },
        },
        select: {
          id: true,
          email: true,
          name: true,
        },
      });
      expect(result).toEqual({
        id: 'new-user-id',
        email: 'new@b.com',
        name: 'New User',
      });
    });

    it('should fall back to email local part as name when displayName is empty', async () => {
      const profile = createProfile({
        displayName: '   ',
        emails: [{ value: 'john.doe@b.com', verified: true }],
      });
      prisma.account.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'new-user-id',
        email: 'john.doe@b.com',
        name: 'john.doe',
      });

      await service.handleOAuth(profile);

      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ name: 'john.doe' }),
        }),
      );
    });

    it('should throw UnauthorizedException when displayName is empty and email local part is empty', async () => {
      // email local part is empty only if email starts with "@"
      const profile = createProfile({
        displayName: '   ',
        emails: [{ value: '@b.com', verified: true }],
      });
      prisma.account.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.handleOAuth(profile)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.handleOAuth(profile)).rejects.toThrow(
        'Google account must have name',
      );
    });

    it('should propagate errors from prisma.account.findUnique', async () => {
      const profile = createProfile();
      prisma.account.findUnique.mockRejectedValue(new Error('db down'));

      await expect(service.handleOAuth(profile)).rejects.toThrow('db down');
    });

    it('should propagate errors from prisma.user.create', async () => {
      const profile = createProfile();
      prisma.account.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockRejectedValue(new Error('unique constraint'));

      await expect(service.handleOAuth(profile)).rejects.toThrow(
        'unique constraint',
      );
    });
  });
});