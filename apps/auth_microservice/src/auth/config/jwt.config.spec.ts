import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createJwtConfig, JwtConfig, jwtConfig } from './jwt.config.js';

describe('jwtConfig', () => {
  const originalEnv = process.env;

  const validEnv = {
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    JWT_ACCESS_TTL: '900',
    JWT_REFRESH_TTL: '604800',
  };

  beforeEach(() => {
    process.env = { ...originalEnv, ...validEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('createJwtConfig', () => {
    it('should return a valid JwtConfig instance with numeric TTLs', () => {
      const config = createJwtConfig();

      expect(config).toBeInstanceOf(JwtConfig);
      expect(config).toEqual({
        accessSecret: validEnv.JWT_ACCESS_SECRET,
        refreshSecret: validEnv.JWT_REFRESH_SECRET,
        accessTtl: 900,
        refreshTtl: 604800,
      });
    });

    it('should throw if JWT_ACCESS_SECRET is missing or empty', () => {
      process.env.JWT_ACCESS_SECRET = '';

      expect(() => createJwtConfig()).toThrow('JWT CONFIG ERROR:');
      expect(() => createJwtConfig()).toThrow('JWT_ACCESS_SECRET cant be empty');
    });

    it('should throw if JWT_ACCESS_SECRET is shorter than 32 characters', () => {
      process.env.JWT_ACCESS_SECRET = 'short-secret';

      expect(() => createJwtConfig()).toThrow(
        'JWT_ACCESS_SECRET must be at least 32 characters long',
      );
    });

    it('should throw if JWT_REFRESH_SECRET is shorter than 32 characters', () => {
      process.env.JWT_REFRESH_SECRET = 'short-secret';

      expect(() => createJwtConfig()).toThrow(
        'JWT_REFRESH_SECRET must be at least 32 characters long',
      );
    });

    it('should throw if JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are identical', () => {
      const sameSecret = 'c'.repeat(32);
      process.env.JWT_ACCESS_SECRET = sameSecret;
      process.env.JWT_REFRESH_SECRET = sameSecret;

      expect(() => createJwtConfig()).toThrow('JWT CONFIG ERROR: INVALID SECRETS');
    });

    it('should throw if JWT_ACCESS_TTL is not an integer', () => {
      process.env.JWT_ACCESS_TTL = '900.5';

      expect(() => createJwtConfig()).toThrow('JWT_ACCESS_TTL must be integer');
    });

    it('should throw if JWT_ACCESS_TTL is not positive', () => {
      process.env.JWT_ACCESS_TTL = '0';

      expect(() => createJwtConfig()).toThrow('JWT_ACCESS_TTL has to be positive');
    });

    it('should throw if JWT_REFRESH_TTL is not an integer', () => {
      process.env.JWT_REFRESH_TTL = 'invalid';

      expect(() => createJwtConfig()).toThrow('JWT_REFRESH_TTL must be integer');
    });

    it('should throw if JWT_REFRESH_TTL is negative or zero', () => {
      process.env.JWT_REFRESH_TTL = '-10';

      expect(() => createJwtConfig()).toThrow('JWT_REFRESH_TTL must be positive');
    });
  });

  describe('registerAs token', () => {
    it('should return the same validated config when called', () => {
      const result = jwtConfig();

      expect(result).toBeInstanceOf(JwtConfig);
      expect(result.accessTtl).toBe(900);
      expect(result.refreshTtl).toBe(604800);
    });
  });
});