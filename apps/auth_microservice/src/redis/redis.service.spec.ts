import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { RedisService } from './redis.service.js';

const mockRedisInstance = {
  status: 'ready',
  on: vi.fn(),
  set: vi.fn(),
  get: vi.fn(),
  del: vi.fn(),
  connect: vi.fn(),
  quit: vi.fn(),
  disconnect: vi.fn(),
  ping: vi.fn(),
};

vi.mock('ioredis', () => ({
  Redis: vi.fn(function () {
    return mockRedisInstance;
  }),
}));

describe('RedisService', () => {
  let service: RedisService;
  const originalEnv = process.env;

  beforeEach(async () => {
    process.env = { ...originalEnv, REDIS_URL: 'redis://localhost:6379' };
    mockRedisInstance.status = 'ready';

    const module: TestingModule = await Test.createTestingModule({
      providers: [RedisService],
    }).compile();

    service = module.get<RedisService>(RedisService);
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('should be defined and initialize Redis client with REDIS_URL and options', () => {
    expect(service).toBeDefined();
    expect(Redis).toHaveBeenCalledWith('redis://localhost:6379', {
      lazyConnect: true,
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });
    expect(mockRedisInstance.on).toHaveBeenCalledWith('error', expect.any(Function));
  });

  it('should log error message when Redis client emits an error event', () => {
    const loggerErrorSpy = vi
      .spyOn((service as any).logger, 'error')
      .mockImplementation(() => undefined);

    const errorCall = mockRedisInstance.on.mock.calls.find(([event]) => event === 'error');
    const errorHandler = errorCall?.[1] as (err: Error) => void;

    errorHandler(new Error('ECONNREFUSED'));

    expect(loggerErrorSpy).toHaveBeenCalledWith('ECONNREFUSED');
  });

  describe('key-value operations', () => {
    it('setValue should call client.set with EX and ttl', async () => {
      mockRedisInstance.set.mockResolvedValue('OK');

      const result = await service.setValue('session-1', '{"userId":"1"}', 3600);

      expect(mockRedisInstance.set).toHaveBeenCalledWith(
        'session-1',
        '{"userId":"1"}',
        'EX',
        3600,
      );
      expect(result).toBe('OK');
    });

    it('getValue should call client.get and return stored value', async () => {
      mockRedisInstance.get.mockResolvedValue('{"userId":"1"}');

      const result = await service.getValue('session-1');

      expect(mockRedisInstance.get).toHaveBeenCalledWith('session-1');
      expect(result).toBe('{"userId":"1"}');
    });

    it('deleteValue should call client.del and return deleted count', async () => {
      mockRedisInstance.del.mockResolvedValue(1);

      const result = await service.deleteValue('session-1');

      expect(mockRedisInstance.del).toHaveBeenCalledWith('session-1');
      expect(result).toBe(1);
    });
  });

  describe('lifecycle hooks', () => {
    it('onModuleInit should connect client and log CONNECTED', async () => {
      const loggerLogSpy = vi
        .spyOn((service as any).logger, 'log')
        .mockImplementation(() => undefined);
      mockRedisInstance.connect.mockResolvedValue(undefined);

      await service.onModuleInit();

      expect(mockRedisInstance.connect).toHaveBeenCalledTimes(1);
      expect(loggerLogSpy).toHaveBeenCalledWith('CONNECTED');
    });

    it('onModuleDestroy should do nothing if client status is already "end"', async () => {
      mockRedisInstance.status = 'end';

      await service.onModuleDestroy();

      expect(mockRedisInstance.quit).not.toHaveBeenCalled();
      expect(mockRedisInstance.disconnect).not.toHaveBeenCalled();
    });

    it('onModuleDestroy should gracefully quit when client is active', async () => {
      mockRedisInstance.status = 'ready';
      mockRedisInstance.quit.mockResolvedValue('OK');

      await service.onModuleDestroy();

      expect(mockRedisInstance.quit).toHaveBeenCalledTimes(1);
      expect(mockRedisInstance.disconnect).not.toHaveBeenCalled();
    });

    it('onModuleDestroy should fallback to disconnect() if quit() throws', async () => {
      mockRedisInstance.status = 'ready';
      mockRedisInstance.quit.mockRejectedValue(new Error('Connection closed'));

      await service.onModuleDestroy();

      expect(mockRedisInstance.quit).toHaveBeenCalledTimes(1);
      expect(mockRedisInstance.disconnect).toHaveBeenCalledTimes(1);
    });
  });

  describe('healthCheck', () => {
    it('should return true when ping responds with "PONG"', async () => {
      mockRedisInstance.ping.mockResolvedValue('PONG');

      const result = await service.healthCheck();

      expect(mockRedisInstance.ping).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });

    it('should return false when ping responds with unexpected value', async () => {
      mockRedisInstance.ping.mockResolvedValue('LOADING');

      const result = await service.healthCheck();

      expect(result).toBe(false);
    });

    it('should return false when ping throws an error', async () => {
      mockRedisInstance.ping.mockRejectedValue(new Error('Redis down'));

      const result = await service.healthCheck();

      expect(result).toBe(false);
    });

    it('should return false if ping exceeds 1000ms timeout', async () => {
      vi.useFakeTimers();
      mockRedisInstance.ping.mockImplementation(() => new Promise(() => undefined));

      const healthPromise = service.healthCheck();
      await vi.advanceTimersByTimeAsync(1000);

      await expect(healthPromise).resolves.toBe(false);
    });
  });
});