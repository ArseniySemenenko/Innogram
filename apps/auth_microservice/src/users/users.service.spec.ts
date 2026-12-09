import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersSelect } from './users.select.js';

vi.mock('bcrypt', () => ({
  hash: vi.fn(),
}));

describe('UsersService', () => {
  let service: UsersService;
  let prisma: PrismaService;

  const mockUser = {
    id: 'user-uuid-123',
    name: 'Tomas Shelby',
    email: 'shelby123@mail.com',
    phone: '+375259217460',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  const mockPrismaService = {
    user: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const createDto: CreateUserDto = {
      name: '  Tomas Shelby  ',
      email: '  SHELBY123@Mail.COM  ',
      phone: '  +375259217460  ',
      password: 'plainPassword123',
    };

    it('should normalize fields, hash password, and create user', async () => {
      vi.mocked(bcrypt.hash).mockResolvedValue('hashedPassword123' as never);
      mockPrismaService.user.create.mockResolvedValue(mockUser);

      const result = await service.create(createDto);

      expect(bcrypt.hash).toHaveBeenCalledWith('plainPassword123', 10);
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: 'Tomas Shelby',
          email: 'shelby123@mail.com',
          phone: '+375259217460',
          passwordHash: 'hashedPassword123',
        },
        select: UsersSelect,
      });
      expect(result).toEqual(mockUser);
    });

    it('should propagate Prisma errors when creation fails', async () => {
      const dbError = new Error('Unique constraint failed');
      vi.mocked(bcrypt.hash).mockResolvedValue('hashedPassword123' as never);
      mockPrismaService.user.create.mockRejectedValue(dbError);

      await expect(service.create(createDto)).rejects.toThrow(dbError);
    });
  });

  describe('findAll', () => {
    it('should return paginated users with default parameters', async () => {
      mockPrismaService.user.findMany.mockResolvedValue([mockUser]);

      const result = await service.findAll();

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        take: 10,
        skip: 0,
        orderBy: { createdAt: 'desc' },
        select: UsersSelect,
      });
      expect(result).toEqual([mockUser]);
    });

    it('should pass custom take and skip parameters to prisma', async () => {
      mockPrismaService.user.findMany.mockResolvedValue([mockUser]);

      const result = await service.findAll(5, 15);

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        take: 5,
        skip: 15,
        orderBy: { createdAt: 'desc' },
        select: UsersSelect,
      });
      expect(result).toEqual([mockUser]);
    });
  });

  describe('findOne', () => {
    it('should return a user when found', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findOne(mockUser.id);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        select: UsersSelect,
      });
      expect(result).toEqual(mockUser);
    });

    it('should throw NotFoundException when user does not exist', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toThrow(
        new NotFoundException('User with id missing-id not found'),
      );
    });
  });

  describe('updateUser', () => {
    it('should normalize fields and update user without hashing password', async () => {
      const updateDto: UpdateUserDto = {
        name: '  Updated Name  ',
        email: '  UPDATED@Mail.com  ',
        phone: '  +375259217460  ',
      };
      const updatedUser = {
        ...mockUser,
        name: 'Updated Name',
        email: 'updated@mail.com',
      };
      mockPrismaService.user.update.mockResolvedValue(updatedUser);

      const result = await service.updateUser(mockUser.id, updateDto);

      expect(bcrypt.hash).not.toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: {
          name: 'Updated Name',
          email: 'updated@mail.com',
          phone: '+375259217460',
        },
        select: UsersSelect,
      });
      expect(result).toEqual(updatedUser);
    });

    it('should hash password and select safe fields when password is updated', async () => {
      const dtoWithPassword: UpdateUserDto = {
        name: '  Tomas Shelby  ',
        email: '  NEW@Mail.com  ',
        phone: '  +375259217460  ',
        password: 'newSecretPassword',
      };
      vi.mocked(bcrypt.hash).mockResolvedValue('newHashedPassword' as never);
      mockPrismaService.user.update.mockResolvedValue(mockUser);

      const result = await service.updateUser(mockUser.id, dtoWithPassword);

      expect(bcrypt.hash).toHaveBeenCalledWith('newSecretPassword', 10);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: {
          name: 'Tomas Shelby',
          email: 'new@mail.com',
          phone: '+375259217460',
          passwordHash: 'newHashedPassword',
        },
        select: UsersSelect,
      });
      expect(result).toEqual(mockUser);
    });

    it('should propagate Prisma errors when update fails', async () => {
      const updateDto: UpdateUserDto = {
        name: 'Test',
        email: 'test@mail.com',
        phone: '+375259217460',
      };
      const dbError = new Error('Record not found');
      mockPrismaService.user.update.mockRejectedValue(dbError);

      await expect(service.updateUser('missing-id', updateDto)).rejects.toThrow(dbError);
    });
  });

  describe('removeUser', () => {
    it('should delete and return the user using UsersSelect', async () => {
      mockPrismaService.user.delete.mockResolvedValue(mockUser);

      const result = await service.removeUser(mockUser.id);

      expect(prisma.user.delete).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        select: UsersSelect,
      });
      expect(result).toEqual(mockUser);
    });

    it('should propagate Prisma errors when delete fails', async () => {
      const dbError = new Error('Record not found');
      mockPrismaService.user.delete.mockRejectedValue(dbError);

      await expect(service.removeUser('missing-id')).rejects.toThrow(dbError);
    });
  });
});