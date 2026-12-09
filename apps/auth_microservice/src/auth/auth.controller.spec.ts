import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';

describe('AuthController', () => {
  let controller: AuthController;
  let mockAuthService: {
    login: ReturnType<typeof vi.fn>;
  };
  let mockUsersService: {
    create: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockAuthService = {
      login: vi.fn(),
    };

    mockUsersService = {
      create: vi.fn(),
    };

    controller = new AuthController(
      mockAuthService as unknown as AuthService,
      mockUsersService as unknown as UsersService,
    );
  });

  describe('login', () => {
    it('should call authService.login with dto and return the result', async () => {
      const dto: LoginDto = {
        email: 'test@example.com',
        password: 'password123',
      };
      const expectedResponse = { accessToken: 'jwt-token' };

      mockAuthService.login.mockResolvedValueOnce(expectedResponse);

      const result = await controller.login(dto);

      expect(mockAuthService.login).toHaveBeenCalledTimes(1);
      expect(mockAuthService.login).toHaveBeenCalledWith(dto);
      expect(result).toEqual(expectedResponse);
    });

    it('should propagate errors thrown by authService.login', async () => {
      const dto: LoginDto = {
        email: 'test@example.com',
        password: 'wrong-password',
      };
      const error = new Error('Invalid credentials');

      mockAuthService.login.mockRejectedValueOnce(error);

      await expect(controller.login(dto)).rejects.toThrow(error);
    });
  });

  describe('signup', () => {
    it('should call usersService.create with dto and return the created user', async () => {
      const dto = {
        email: 'new@example.com',
        password: 'password123',
      } as CreateUserDto;
      const expectedUser = { id: 1, email: 'new@example.com' };

      mockUsersService.create.mockResolvedValueOnce(expectedUser);

      const result = await controller.signup(dto);

      expect(mockUsersService.create).toHaveBeenCalledTimes(1);
      expect(mockUsersService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(expectedUser);
    });

    it('should propagate errors thrown by usersService.create', async () => {
      const dto = {
        email: 'existing@example.com',
        password: 'password123',
      } as CreateUserDto;
      const error = new Error('User already exists');

      mockUsersService.create.mockRejectedValueOnce(error);

      await expect(controller.signup(dto)).rejects.toThrow(error);
    });
  });
});
