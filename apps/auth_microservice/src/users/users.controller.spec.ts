import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import request from 'supertest';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { GetUsersDto } from './dto/get-users.dto.js';

describe('UsersController', () => {
  let controller: UsersController;
  let service: UsersService;
  let app: INestApplication;

  const mockUser = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    name: 'Tomas Shelby',
    email: 'shelby123@mail.com',
    phone: '+375259217460',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const mockUsersService = {
    create: vi.fn(),
    findAll: vi.fn(),
    findOne: vi.fn(),
    updateUser: vi.fn(),
    removeUser: vi.fn(),
  };

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    service = module.get<UsersService>(UsersService);

    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
      }),
    );
    await app.init();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Unit tests', () => {
    it('should be defined', () => {
      expect(controller).toBeDefined();
    });

    describe('create', () => {
      it('should create a new user and return it', async () => {
        const dto: CreateUserDto = {
          name: 'Tomas Shelby',
          email: 'shelby123@mail.com',
          phone: '+375259217460',
          password: 'Password123!',
        };

        mockUsersService.create.mockResolvedValue(mockUser);

        const result = await controller.create(dto);

        expect(service.create).toHaveBeenCalledTimes(1);
        expect(service.create).toHaveBeenCalledWith(dto);
        expect(result).toEqual(mockUser);
      });
    });

    describe('findAll', () => {
      it('should pass GetUsersDto take and skip to service', async () => {
        const dto: GetUsersDto = { take: 10, skip: 1 };
        mockUsersService.findAll.mockResolvedValue([mockUser]);

        const result = await controller.findAll(dto);

        expect(service.findAll).toHaveBeenCalledTimes(1);
        expect(service.findAll).toHaveBeenCalledWith(10, 1);
        expect(result).toEqual([mockUser]);
      });

      it('should pass undefined when GetUsersDto fields are omitted', async () => {
        const dto = {} as GetUsersDto;
        mockUsersService.findAll.mockResolvedValue([mockUser]);

        const result = await controller.findAll(dto);

        expect(service.findAll).toHaveBeenCalledWith(undefined, undefined);
        expect(result).toEqual([mockUser]);
      });
    });

    describe('findOne', () => {
      it('should return a user by id', async () => {
        mockUsersService.findOne.mockResolvedValue(mockUser);

        const result = await controller.findOne(mockUser.id);

        expect(service.findOne).toHaveBeenCalledTimes(1);
        expect(service.findOne).toHaveBeenCalledWith(mockUser.id);
        expect(result).toEqual(mockUser);
      });
    });

    describe('update', () => {
      it('should update a user and return updated entity', async () => {
        const dto: UpdateUserDto = {
          name: 'Updated User',
          email: 'updated@mail.com',
          phone: '+375259217460',
        };
        const updated = { ...mockUser, ...dto };
        mockUsersService.updateUser.mockResolvedValue(updated);

        const result = await controller.update(mockUser.id, dto);

        expect(service.updateUser).toHaveBeenCalledTimes(1);
        expect(service.updateUser).toHaveBeenCalledWith(mockUser.id, dto);
        expect(result).toEqual(updated);
      });
    });

    describe('remove', () => {
      it('should delete a user and return deleted entity', async () => {
        mockUsersService.removeUser.mockResolvedValue(mockUser);

        const result = await controller.remove(mockUser.id);

        expect(service.removeUser).toHaveBeenCalledTimes(1);
        expect(service.removeUser).toHaveBeenCalledWith(mockUser.id);
        expect(result).toEqual(mockUser);
      });
    });
  });

  describe('HTTP Validation & Error Responses', () => {
    describe('POST /users/create', () => {
      it('201 Created — creates user with valid DTO', async () => {
        mockUsersService.create.mockResolvedValue(mockUser);

        const res = await request(app.getHttpServer())
          .post('/users/create')
          .send({
            name: 'Tomas Shelby',
            email: 'shelby123@mail.com',
            phone: '+375259217460',
            password: 'Password123!',
          })
          .expect(201);

        expect(res.body).toEqual(mockUser);
      });

      it('400 Bad Request — rejects invalid DTO fields', async () => {
        const res = await request(app.getHttpServer())
          .post('/users/create')
          .send({
            name: '',
            email: 'not-an-email',
            phone: '12345',
            password: '123',
          })
          .expect(400);

        expect(res.body.statusCode).toBe(400);
        expect(Array.isArray(res.body.message)).toBe(true);
        expect(mockUsersService.create).not.toHaveBeenCalled();
      });

      it('400 Bad Request — rejects non-whitelisted fields', async () => {
        await request(app.getHttpServer())
          .post('/users/create')
          .send({
            name: 'Tomas Shelby',
            email: 'shelby123@mail.com',
            phone: '+375259217460',
            password: 'Password123!',
            role: 'ADMIN',
          })
          .expect(400);

        expect(mockUsersService.create).not.toHaveBeenCalled();
      });

      it('409 Conflict — returns conflict response when user already exists', async () => {
        mockUsersService.create.mockRejectedValue(
          new ConflictException('User with this email or phone already exists'),
        );

        const res = await request(app.getHttpServer())
          .post('/users/create')
          .send({
            name: 'Tomas Shelby',
            email: 'shelby123@mail.com',
            phone: '+375259217460',
            password: 'Password123!',
          })
          .expect(409);

        expect(res.body).toMatchObject({
          statusCode: 409,
          message: 'User with this email or phone already exists',
          error: 'Conflict',
        });
      });
    });

    describe('GET /users (URL query params)', () => {
      it('200 OK — returns list of users when no query params are provided', async () => {
        mockUsersService.findAll.mockResolvedValue([mockUser]);

        const res = await request(app.getHttpServer())
          .get('/users')
          .query({})
          .expect(200);

        expect(res.body).toEqual([mockUser]);
        expect(mockUsersService.findAll).toHaveBeenCalledWith(undefined, undefined);
      });

      it('200 OK — parses and passes valid take and skip URL query params', async () => {
        mockUsersService.findAll.mockResolvedValue([mockUser]);

        const res = await request(app.getHttpServer())
          .get('/users')
          .query({ take: '5', skip: '1' })
          .expect(200);

        expect(res.body).toEqual([mockUser]);
        expect(mockUsersService.findAll).toHaveBeenCalledWith(5, 1);
      });

      it('200 OK — accepts only take query param without skip', async () => {
        mockUsersService.findAll.mockResolvedValue([mockUser]);

        const res = await request(app.getHttpServer())
          .get('/users')
          .query({ take: '25' })
          .expect(200);

        expect(res.body).toEqual([mockUser]);
        expect(mockUsersService.findAll).toHaveBeenCalledWith(25, undefined);
      });

      it('400 Bad Request — rejects take exceeding Max(100) in URL query', async () => {
        await request(app.getHttpServer())
          .get('/users')
          .query({ take: '101', skip: '1' })
          .expect(400);

        expect(mockUsersService.findAll).not.toHaveBeenCalled();
      });

      it('400 Bad Request — rejects take or skip below Min(1) in URL query', async () => {
        await request(app.getHttpServer())
          .get('/users')
          .query({ take: '0', skip: '0' })
          .expect(400);

        expect(mockUsersService.findAll).not.toHaveBeenCalled();
      });

      it('400 Bad Request — rejects non-integer URL query params', async () => {
        await request(app.getHttpServer())
          .get('/users')
          .query({ take: 'abc', skip: '1.5' })
          .expect(400);

        expect(mockUsersService.findAll).not.toHaveBeenCalled();
      });

      it('400 Bad Request — rejects unknown URL query params', async () => {
        await request(app.getHttpServer())
          .get('/users')
          .query({ take: '5', filter: 'active' })
          .expect(400);

        expect(mockUsersService.findAll).not.toHaveBeenCalled();
      });
    });

    describe('GET /users/:id', () => {
      it('200 OK — returns user when found', async () => {
        mockUsersService.findOne.mockResolvedValue(mockUser);

        const res = await request(app.getHttpServer())
          .get(`/users/${mockUser.id}`)
          .expect(200);

        expect(res.body).toEqual(mockUser);
      });

      it('404 Not Found — returns 404 when user does not exist', async () => {
        mockUsersService.findOne.mockRejectedValue(
          new NotFoundException('User with id missing-id not found'),
        );

        const res = await request(app.getHttpServer())
          .get('/users/missing-id')
          .expect(404);

        expect(res.body).toMatchObject({
          statusCode: 404,
          message: 'User with id missing-id not found',
          error: 'Not Found',
        });
      });
    });

    describe('PATCH /users/:id', () => {
      it('200 OK — updates user with valid DTO', async () => {
        const dto = {
          name: 'Updated Name',
          email: 'updated@mail.com',
          phone: '+375259217460',
        };
        const updatedUser = { ...mockUser, ...dto };
        mockUsersService.updateUser.mockResolvedValue(updatedUser);

        const res = await request(app.getHttpServer())
          .patch(`/users/${mockUser.id}`)
          .send(dto)
          .expect(200);

        expect(res.body).toEqual(updatedUser);
      });

      it('400 Bad Request — rejects invalid update DTO', async () => {
        await request(app.getHttpServer())
          .patch(`/users/${mockUser.id}`)
          .send({ email: 'bad-email', phone: 'bad-phone' })
          .expect(400);

        expect(mockUsersService.updateUser).not.toHaveBeenCalled();
      });

      it('404 Not Found — returns 404 when user to update is missing', async () => {
        mockUsersService.updateUser.mockRejectedValue(
          new NotFoundException('User with id missing-id not found'),
        );

        const res = await request(app.getHttpServer())
          .patch('/users/missing-id')
          .send({
            name: 'Updated Name',
            email: 'updated@mail.com',
            phone: '+375259217460',
          })
          .expect(404);

        expect(res.body.message).toBe('User with id missing-id not found');
      });

      it('409 Conflict — returns 409 on duplicate email or phone', async () => {
        mockUsersService.updateUser.mockRejectedValue(
          new ConflictException('User with this email or phone already exists'),
        );

        const res = await request(app.getHttpServer())
          .patch(`/users/${mockUser.id}`)
          .send({
            name: 'Updated Name',
            email: 'taken@mail.com',
            phone: '+375259217460',
          })
          .expect(409);

        expect(res.body.message).toBe('User with this email or phone already exists');
      });
    });

    describe('DELETE /users/:id', () => {
      it('200 OK — deletes user and returns entity', async () => {
        mockUsersService.removeUser.mockResolvedValue(mockUser);

        const res = await request(app.getHttpServer())
          .delete(`/users/${mockUser.id}`)
          .expect(200);

        expect(res.body).toEqual(mockUser);
      });

      it('404 Not Found — returns 404 when user to delete is missing', async () => {
        mockUsersService.removeUser.mockRejectedValue(
          new NotFoundException('User with id missing-id not found'),
        );

        const res = await request(app.getHttpServer())
          .delete('/users/missing-id')
          .expect(404);

        expect(res.body.message).toBe('User with id missing-id not found');
      });
    });
  });
});