import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';
import { RedisService } from './redis/redis.service.js';

describe('AppService', () => {
  let service: AppService;

  const prisma = { healthCheck: vi.fn() };
  const redis = { healthCheck: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        AppService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: redis },
      ],
    }).compile();

    service = moduleRef.get(AppService);
  });

  it('returns true when Postgres and Redis are available', async () => {
    prisma.healthCheck.mockResolvedValue(true);
    redis.healthCheck.mockResolvedValue(true);

    await expect(service.healthCheck()).resolves.toBe(true);
  });

  it('returns false when Redis is unavailable', async () => {
    prisma.healthCheck.mockResolvedValue(true);
    redis.healthCheck.mockResolvedValue(false);

    await expect(service.healthCheck()).resolves.toBe(false);
  });

  it('returns false when Postgres is unavailable', async () => {
    prisma.healthCheck.mockResolvedValue(false);
    redis.healthCheck.mockResolvedValue(true);

    await expect(service.healthCheck()).resolves.toBe(false);
  });
});