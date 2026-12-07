import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from 'vitest';

const { client } = vi.hoisted(() => ({
  client: {
    status: 'ready',
    connect: vi.fn(),
    quit: vi.fn(),
    disconnect: vi.fn(),
    ping: vi.fn(),
    on: vi.fn(),
  },
}));

vi.mock('ioredis', () => ({
  Redis: vi.fn(function RedisMock() {
    return client;
  }),
}));

import { Redis } from 'ioredis';
import { RedisService } from './redis.service.js';

describe('RedisService', () => {
  let service: RedisService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('REDIS_URL', 'redis://test:6379');
    client.status = 'ready';
    service = new RedisService();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('creates a client with REDIS_URL and subscribes to error events', () => {
    expect(Redis).toHaveBeenCalledWith(
      'redis://test:6379',
      expect.objectContaining({ lazyConnect: true }),
    );
    expect(client.on).toHaveBeenCalledWith('error', expect.any(Function));
  });

  it('connects on module init', async () => {
    await service.onModuleInit();

    expect(client.connect).toHaveBeenCalledTimes(1);
  });

  it('returns true when ping replies with PONG', async () => {
    client.ping.mockResolvedValue('PONG');

    await expect(service.healthCheck()).resolves.toBe(true);
  });

  it('returns false when ping fails', async () => {
    client.ping.mockRejectedValue(new Error('connection lost'));

    await expect(service.healthCheck()).resolves.toBe(false);
  });

  it('closes the connection on module destroy', async () => {
    await service.onModuleDestroy();

    expect(client.quit).toHaveBeenCalledTimes(1);
  });

  it('does not close an already closed client', async () => {
    client.status = 'end';

    await service.onModuleDestroy();

    expect(client.quit).not.toHaveBeenCalled();
    expect(client.disconnect).not.toHaveBeenCalled();
  });
});