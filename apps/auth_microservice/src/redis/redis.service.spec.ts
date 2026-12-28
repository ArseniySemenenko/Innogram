import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Hoisted factory so vi.mock can reference these before imports.
const { mockRedisFactory } = vi.hoisted(() => {
  // Creates a fresh mock client. Used both for the root client and for duplicate().
  function createMockClient() {
    const multi = {
      set: vi.fn(),
      del: vi.fn(),
      exec: vi.fn(),
    };
    // Each multi chain returns itself so .set().exec() works.
    multi.set.mockReturnValue(multi);
    multi.del.mockReturnValue(multi);

    const client = {
      connect: vi.fn(),
      quit: vi.fn(),
      disconnect: vi.fn(),
      ping: vi.fn(),
      on: vi.fn(),
      get: vi.fn(),
      set: vi.fn(),
      watch: vi.fn(),
      unwatch: vi.fn(),
      multi: vi.fn(() => multi),
      duplicate: vi.fn(),
      status: 'ready' as string,
      // expose multi for assertions
      __multi: multi,
    };
    // duplicate() returns a brand new mock client each time.
    client.duplicate.mockImplementation(() => createMockClient());
    return client;
  }

  return { mockRedisFactory: { createMockClient } };
});

// We keep a reference to the root client the service will use.
let rootClient: ReturnType<typeof mockRedisFactory.createMockClient>;

vi.mock('ioredis', () => {
  class RedisMock {
    constructor() {
      rootClient = mockRedisFactory.createMockClient();
      return rootClient as unknown as RedisMock;
    }
  }
  return { Redis: RedisMock };
});

import { RedisService } from './redis.service.js';

describe('RedisService', () => {
  let service: RedisService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new RedisService();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should register an error listener on the root client', () => {
      expect(rootClient.on).toHaveBeenCalledWith('error', expect.any(Function));
    });

    it('should log the error message when the root client emits an error', () => {
      const handler = rootClient.on.mock.calls.find(
        ([event]) => event === 'error',
      )?.[1] as (e: Error) => void;

      const loggerSpy = vi.spyOn((service as any).logger, 'error');
      handler(new Error('connection failed'));

      expect(loggerSpy).toHaveBeenCalledWith('connection failed');
    });
  });

  describe('onModuleInit', () => {
    it('should connect the root client and log CONNECTED', async () => {
      rootClient.connect.mockResolvedValue(undefined);
      const loggerSpy = vi.spyOn((service as any).logger, 'log');

      await service.onModuleInit();

      expect(rootClient.connect).toHaveBeenCalledTimes(1);
      expect(loggerSpy).toHaveBeenCalledWith('CONNECTED');
    });

    it('should propagate errors from connect', async () => {
      rootClient.connect.mockRejectedValue(new Error('connect failed'));

      await expect(service.onModuleInit()).rejects.toThrow('connect failed');
    });
  });

  describe('onModuleDestroy', () => {
    it('should do nothing when status is already "end"', async () => {
      rootClient.status = 'end';

      await service.onModuleDestroy();

      expect(rootClient.quit).not.toHaveBeenCalled();
      expect(rootClient.disconnect).not.toHaveBeenCalled();
    });

    it('should quit the client when status is not "end"', async () => {
      rootClient.status = 'ready';
      rootClient.quit.mockResolvedValue('OK');

      await service.onModuleDestroy();

      expect(rootClient.quit).toHaveBeenCalledTimes(1);
      expect(rootClient.disconnect).not.toHaveBeenCalled();
    });

    it('should fallback to disconnect when quit fails', async () => {
      rootClient.status = 'ready';
      rootClient.quit.mockRejectedValue(new Error('quit failed'));

      await service.onModuleDestroy();

      expect(rootClient.quit).toHaveBeenCalledTimes(1);
      expect(rootClient.disconnect).toHaveBeenCalledTimes(1);
    });
  });

  describe('getValue', () => {
    it('should return the value from the root client', async () => {
      rootClient.get.mockResolvedValue('value');

      const result = await service.getValue('key');

      expect(rootClient.get).toHaveBeenCalledWith('key');
      expect(result).toBe('value');
    });
  });

  describe('setValue', () => {
    it('should set the value with EX ttl on the root client', async () => {
      rootClient.set.mockResolvedValue('OK');

      const result = await service.setValue('key', 'value', 60);

      expect(rootClient.set).toHaveBeenCalledWith('key', 'value', 'EX', 60);
      expect(result).toBe('OK');
    });
  });

  describe('healthCheck', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('should return true when ping resolves to PONG in time', async () => {
      rootClient.ping.mockResolvedValue('PONG');

      const resultPromise = service.healthCheck();
      await vi.advanceTimersByTimeAsync(0);
      expect(await resultPromise).toBe(true);
    });

    it('should return false when ping resolves to something other than PONG', async () => {
      rootClient.ping.mockResolvedValue('NOT_PONG');

      const resultPromise = service.healthCheck();
      await vi.advanceTimersByTimeAsync(0);
      expect(await resultPromise).toBe(false);
    });

    it('should return false when ping rejects', async () => {
      rootClient.ping.mockRejectedValue(new Error('ping failed'));

      const resultPromise = service.healthCheck();
      await vi.advanceTimersByTimeAsync(0);
      expect(await resultPromise).toBe(false);
    });

    it('should return false when ping exceeds the timeout', async () => {
      rootClient.ping.mockImplementation(() => new Promise(() => {}));

      const resultPromise = service.healthCheck();
      await vi.advanceTimersByTimeAsync(1000);
      expect(await resultPromise).toBe(false);
    });
  });

  describe('compareAndSet', () => {
    it('should set new value with EX ttl and return result when value matches', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.__multi.exec.mockResolvedValue([[null, 'OK']]);
      dupClient.unwatch.mockResolvedValue('OK');

      const result = await service.compareAndSet('key', 'old-value', 'new-value', 60);

      expect(dupClient.connect).toHaveBeenCalledTimes(1);
      expect(dupClient.watch).toHaveBeenCalledWith('key');
      expect(dupClient.get).toHaveBeenCalledWith('key');
      expect(dupClient.__multi.set).toHaveBeenCalledWith('key', 'new-value', 'EX', 60);
      expect(dupClient.__multi.exec).toHaveBeenCalledTimes(1);
      expect(result).toBe('OK');
      expect(dupClient.disconnect).toHaveBeenCalledTimes(1);
    });

    it('should return false when stored value does not match', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('other-value');

      const result = await service.compareAndSet('key', 'old-value', 'new-value', 60);

      expect(result).toBe(false);
      expect(dupClient.__multi.set).not.toHaveBeenCalled();
      expect(dupClient.__multi.exec).not.toHaveBeenCalled();
      expect(dupClient.unwatch).toHaveBeenCalledTimes(1);
      expect(dupClient.disconnect).toHaveBeenCalledTimes(1);
    });

    it('should retry when multi.exec returns null and succeed on a later attempt', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.unwatch.mockResolvedValue('OK');
      // First exec → null (WATCH was triggered), second exec → success
      dupClient.__multi.exec
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce([[null, 'OK']]);

      const result = await service.compareAndSet('key', 'old-value', 'new-value', 60, 2);

      expect(dupClient.__multi.exec).toHaveBeenCalledTimes(2);
      expect(result).toBe('OK');
    });

    it('should throw when max retries are exhausted', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.unwatch.mockResolvedValue('OK');
      dupClient.__multi.exec.mockResolvedValue(null);

      await expect(
        service.compareAndSet('key', 'old-value', 'new-value', 60, 3),
      ).rejects.toThrow('Redis transaction: max retries done');
      expect(dupClient.__multi.exec).toHaveBeenCalledTimes(3);
      expect(dupClient.disconnect).toHaveBeenCalledTimes(1);
    });

    it('should throw when multi returns an empty transaction result', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.unwatch.mockResolvedValue('OK');
      dupClient.__multi.exec.mockResolvedValue([]);

      await expect(
        service.compareAndSet('key', 'old-value', 'new-value', 60),
      ).rejects.toThrow('Unexpected empty transaction result');
    });

    it('should rethrow the command error from the transaction result', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      const cmdError = new Error('WRONGTYPE');
      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.unwatch.mockResolvedValue('OK');
      dupClient.__multi.exec.mockResolvedValue([[cmdError, undefined]]);

      await expect(
        service.compareAndSet('key', 'old-value', 'new-value', 60),
      ).rejects.toBe(cmdError);
    });

    it('should always disconnect the duplicate client even on error', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockRejectedValue(new Error('connect failed'));

      await expect(
        service.compareAndSet('key', 'old-value', 'new-value', 60),
      ).rejects.toThrow('connect failed');
      expect(dupClient.disconnect).toHaveBeenCalledTimes(1);
    });
  });

  describe('compareAndDelete', () => {
    it('should delete the key and return result when value matches', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.unwatch.mockResolvedValue('OK');
      dupClient.__multi.exec.mockResolvedValue([[null, 1]]);

      const result = await service.compareAndDelete('key', 'old-value');

      expect(dupClient.watch).toHaveBeenCalledWith('key');
      expect(dupClient.__multi.del).toHaveBeenCalledWith('key');
      expect(dupClient.__multi.exec).toHaveBeenCalledTimes(1);
      expect(result).toBe(1);
      expect(dupClient.disconnect).toHaveBeenCalledTimes(1);
    });

    it('should return false when stored value does not match', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('other-value');

      const result = await service.compareAndDelete('key', 'old-value');

      expect(result).toBe(false);
      expect(dupClient.__multi.del).not.toHaveBeenCalled();
      expect(dupClient.unwatch).toHaveBeenCalledTimes(1);
      expect(dupClient.disconnect).toHaveBeenCalledTimes(1);
    });

    it('should retry when exec returns null and succeed later', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.unwatch.mockResolvedValue('OK');
      dupClient.__multi.exec
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce([[null, 1]]);

      const result = await service.compareAndDelete('key', 'old-value', 2);

      expect(dupClient.__multi.exec).toHaveBeenCalledTimes(2);
      expect(result).toBe(1);
    });

    it('should throw when max retries are exhausted', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.unwatch.mockResolvedValue('OK');
      dupClient.__multi.exec.mockResolvedValue(null);

      await expect(service.compareAndDelete('key', 'old-value', 3)).rejects.toThrow(
        'Redis transaction: max retries done',
      );
      expect(dupClient.__multi.exec).toHaveBeenCalledTimes(3);
    });

    it('should rethrow the command error from the transaction result', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      const cmdError = new Error('WRONGTYPE');
      dupClient.connect.mockResolvedValue(undefined);
      dupClient.watch.mockResolvedValue('OK');
      dupClient.get.mockResolvedValue('old-value');
      dupClient.unwatch.mockResolvedValue('OK');
      dupClient.__multi.exec.mockResolvedValue([[cmdError, undefined]]);

      await expect(service.compareAndDelete('key', 'old-value')).rejects.toBe(cmdError);
    });

    it('should always disconnect the duplicate client even on error', async () => {
      const dupClient = mockRedisFactory.createMockClient();
      rootClient.duplicate.mockReturnValueOnce(dupClient);

      dupClient.connect.mockRejectedValue(new Error('connect failed'));

      await expect(service.compareAndDelete('key', 'old-value')).rejects.toThrow(
        'connect failed',
      );
      expect(dupClient.disconnect).toHaveBeenCalledTimes(1);
    });
  });
});