import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';

describe('AuthController', () => {
    let controller: AuthController;
    let authService: {
        login: ReturnType<typeof vi.fn>;
        signup: ReturnType<typeof vi.fn>;
    };
    let usersService: Record<string, unknown>;

    const mockTokens = {
        accessToken: 'mock-access-token',
        refreshToken: 'mock-refresh-token',
    };

    beforeEach(async () => {
        authService = {
            login: vi.fn(),
            signup: vi.fn(),
        };

        usersService = {};

        const module: TestingModule = await Test.createTestingModule({
            controllers: [AuthController],
            providers: [
                { provide: AuthService, useValue: authService },
                { provide: UsersService, useValue: usersService },
            ],
        }).compile();

        controller = module.get<AuthController>(AuthController);

        vi.clearAllMocks();
    });

    describe('login', () => {
        const loginDto: LoginDto = {
            email: 'test@example.com',
            password: 'plainPassword123',
        };

        it('should call authService.login with dto and return tokens', async () => {
            authService.login.mockResolvedValue(mockTokens);

            const result = await controller.login(loginDto);

            expect(result).toEqual(mockTokens);
            expect(authService.login).toHaveBeenCalledTimes(1);
            expect(authService.login).toHaveBeenCalledWith(loginDto);
        });

        it('should propagate error when authService.login fails', async () => {
            const loginError = new Error('Unauthorized');
            authService.login.mockRejectedValue(loginError);

            await expect(controller.login(loginDto)).rejects.toThrow(
                loginError,
            );
        });
    });

    describe('signup', () => {
        const createUserDto = {
            email: 'new@example.com',
            password: 'plainPassword123',
        } as CreateUserDto;

        it('should call authService.signup with dto and return tokens', async () => {
            authService.signup.mockResolvedValue(mockTokens);

            const result = await controller.signup(createUserDto);

            expect(result).toEqual(mockTokens);
            expect(authService.signup).toHaveBeenCalledTimes(1);
            expect(authService.signup).toHaveBeenCalledWith(createUserDto);
        });

        it('should propagate error when authService.signup fails', async () => {
            const signupError = new Error('Resource already exists');
            authService.signup.mockRejectedValue(signupError);

            await expect(controller.signup(createUserDto)).rejects.toThrow(
                signupError,
            );
        });
    });
});
