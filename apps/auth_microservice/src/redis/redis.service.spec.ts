import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { RedisService } from './redis.service.js';

vi.mock('ioredis', () => {
  return {
    Redis: vi.fn(),
  };
});

describe('RedisService', () => {
  let service: RedisService;
  let mockRedisClient: {
    on: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
    quit: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    ping: ReturnType<typeof vi.fn>;
    status: string;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.REDIS_URL = 'redis://localhost:6379';

    mockRedisClient = {
      on: vi.fn(),
      connect: vi.fn().mockResolvedValue(undefined),
      quit: vi.fn().mockResolvedValue('OK'),
      disconnect: vi.fn(),
      ping: vi.fn().mockResolvedValue('PONG'),
      status: 'ready',
    };

    vi.mocked(Redis).mockImplementation(function () {
      return mockRedisClient as unknown as Redis;
    });

    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    service = new RedisService();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete process.env.REDIS_URL;
  });

  describe('constructor', () => {
    it('should initialize Redis client with expected options and register error listener', () => {
      expect(Redis).toHaveBeenCalledWith('redis://localhost:6379', {
        lazyConnect: true,
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
      });
      expect(mockRedisClient.on).toHaveBeenCalledWith('error', expect.any(Function));
    });

    it('should log error when Redis client emits error event', () => {
      const errorCallback = mockRedisClient.on.mock.calls.find(
        (call) => call[0] === 'error'
      )?.[1];

      errorCallback(new Error('Connection refused'));
      expect(Logger.prototype.error).toHaveBeenCalledWith('Connection refused');
    });
  });

  describe('onModuleInit', () => {
    it('should connect to Redis and log success message', async () => {
      await service.onModuleInit();

      expect(mockRedisClient.connect).toHaveBeenCalledTimes(1);
      expect(Logger.prototype.log).toHaveBeenCalledWith('CONNECTED');
    });
  });

  describe('onModuleDestroy', () => {
    it('should do nothing if client status is already "end"', async () => {
      mockRedisClient.status = 'end';

      await service.onModuleDestroy();

      expect(mockRedisClient.quit).not.toHaveBeenCalled();
      expect(mockRedisClient.disconnect).not.toHaveBeenCalled();
    });

    it('should gracefully close connection using quit()', async () => {
      await service.onModuleDestroy();

      expect(mockRedisClient.quit).toHaveBeenCalledTimes(1);
      expect(mockRedisClient.disconnect).not.toHaveBeenCalled();
    });

    it('should fallback to disconnect() if quit() throws an error', async () => {
      mockRedisClient.quit.mockRejectedValueOnce(new Error('Quit failed'));

      await service.onModuleDestroy();

      expect(mockRedisClient.quit).toHaveBeenCalledTimes(1);
      expect(mockRedisClient.disconnect).toHaveBeenCalledTimes(1);
    });
  });

  describe('healthCheck', () => {
    it('should return "PONG" when Redis responds in time', async () => {
      const result = await service.healthCheck();

      expect(mockRedisClient.ping).toHaveBeenCalledTimes(1);
      expect(result).toBe('PONG');
    });

    it('should return false when ping() rejects', async () => {
      mockRedisClient.ping.mockRejectedValueOnce(new Error('Redis down'));

      const result = await service.healthCheck();

      expect(result).toBe(false);
    });

    it('should return false when ping() exceeds 1000ms timeout', async () => {
      vi.useFakeTimers();
      mockRedisClient.ping.mockImplementation(() => new Promise(() => {}));

      const healthCheckPromise = service.healthCheck();

      await vi.advanceTimersByTimeAsync(1000);

      const result = await healthCheckPromise;
      expect(result).toBe(false);
    });
  });
});
