import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';

describe('AuthController', () => {
    let controller: AuthController;
    let authService: { login: ReturnType<typeof vi.fn> };
    let usersService: { create: ReturnType<typeof vi.fn> };

    const loginDto: LoginDto = {
        email: 'test@example.com',
        password: 'plainPassword123',
    };

    const createUserDto: CreateUserDto = {
        email: 'new@example.com',
        password: 'plainPassword123',
        name: 'John Doe',
    } as CreateUserDto; // adjust fields to match your actual CreateUserDto

    beforeEach(async () => {
        authService = { login: vi.fn() };
        usersService = { create: vi.fn() };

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
        it('should delegate to authService.login and return its result', async () => {
            authService.login.mockResolvedValue('Authorized');

            const result = await controller.login(loginDto);

            expect(result).toBe('Authorized');
            expect(authService.login).toHaveBeenCalledOnce();
            expect(authService.login).toHaveBeenCalledWith(loginDto);
        });

        it('should propagate errors thrown by authService.login', async () => {
            const error = new Error('Unauthorized');
            authService.login.mockRejectedValue(error);

            await expect(controller.login(loginDto)).rejects.toThrow(error);
            expect(authService.login).toHaveBeenCalledWith(loginDto);
        });
    });

    describe('signup', () => {
        it('should delegate to usersService.create and return its result', async () => {
            const createdUser = { id: '1', email: createUserDto.email };
            usersService.create.mockResolvedValue(createdUser);

            const result = await controller.signup(createUserDto);

            expect(result).toBe(createdUser);
            expect(usersService.create).toHaveBeenCalledOnce();
            expect(usersService.create).toHaveBeenCalledWith(createUserDto);
        });

        it('should propagate errors thrown by usersService.create', async () => {
            const error = new Error('Email already taken');
            usersService.create.mockRejectedValue(error);

            await expect(controller.signup(createUserDto)).rejects.toThrow(
                error,
            );
            expect(usersService.create).toHaveBeenCalledWith(createUserDto);
        });
    });
});