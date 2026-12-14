import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { LoginDto } from './dto/login.dto.js';
import { AuthService } from './auth.service.js';
import { ApiConflictResponse, ApiOkResponse, ApiOperation, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { UsersService } from '../users/users.service.js';
import { TokensDto } from './dto/tokens.dto.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';

@Controller('auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        private readonly usersService: UsersService,
    ){}

    @ApiOperation({ summary: "Login by email and password" })
    @ApiOkResponse({
        type: TokensDto, example: {
            accessToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXhkcHZtYzUwMDAxMDFxd3ozOXZndmMxIiwiZW1haWwiOiJzaWdudXBAZ21haWwuY29tIiwidHlwZSI6ImFjY2VzcyIsImlhdCI6MTc5NjgyODIwOCwiZXhwIjoxNzk2ODI5MTA4fQ.ddYImScQxnlJwODwHWoLPxJGdzuC4fuOUyMRbuVM5KE",
            refreshToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXhkcHZtYzUwMDAxMDFxd3ozOXZndmMxIiwiZW1haWwiOiJzaWdudXBAZ21haWwuY29tIiwidHlwZSI6InJlZnJlc2giLCJpYXQiOjE3OTY4MjgyMDgsImV4cCI6MTc5NzEyODIwOH0.Z39d-qlXKyj8TfB3jfCGvuntix73bM0DzWWsqUa8zdo"
        },
        description: "Login successful"
    })
    @ApiUnauthorizedResponse({
        example: {
            message: "Unauthorized",
            statusCode: 401
    }})
    @Post("login")
    @HttpCode(HttpStatus.OK)
    async login(@Body() dto: LoginDto) {
        return this.authService.login(dto);
    }

    @ApiOperation({ summary: "User sign up (same as create)" })
    @ApiOkResponse({
        type: TokensDto, example: {
            accessToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXhkcHZtYzUwMDAxMDFxd3ozOXZndmMxIiwiZW1haWwiOiJzaWdudXBAZ21haWwuY29tIiwidHlwZSI6ImFjY2VzcyIsImlhdCI6MTc5NjgyODIwOCwiZXhwIjoxNzk2ODI5MTA4fQ.ddYImScQxnlJwODwHWoLPxJGdzuC4fuOUyMRbuVM5KE",
            refreshToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXhkcHZtYzUwMDAxMDFxd3ozOXZndmMxIiwiZW1haWwiOiJzaWdudXBAZ21haWwuY29tIiwidHlwZSI6InJlZnJlc2giLCJpYXQiOjE3OTY4MjgyMDgsImV4cCI6MTc5NzEyODIwOH0.Z39d-qlXKyj8TfB3jfCGvuntix73bM0DzWWsqUa8zdo"
        },
        description: "Signup successful, created user"
    })
    @ApiConflictResponse({
        example: {
            message: "Resource already exists",
            error: "Conflict",
            statusCode: 409
        },
        description: "Sign up as existed user"
    })
    @ApiUnauthorizedResponse({
        example: {
            message: "Unauthorized",
            statusCode: 401
    }})
    @Post("signup")
    async signup(@Body() dto: CreateUserDto) {
        return this.authService.signup(dto);
    }

    @ApiOperation({ summary: "Refresh access and refresh tokens" })
    @ApiOkResponse({
        type: TokensDto, example: {
            accessToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXhkcHZtYzUwMDAxMDFxd3ozOXZndmMxIiwiZW1haWwiOiJzaWdudXBAZ21haWwuY29tIiwidHlwZSI6ImFjY2VzcyIsImlhdCI6MTc5NjgyODIwOCwiZXhwIjoxNzk2ODI5MTA4fQ.ddYImScQxnlJwODwHWoLPxJGdzuC4fuOUyMRbuVM5KE",
            refreshToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXhkcHZtYzUwMDAxMDFxd3ozOXZndmMxIiwiZW1haWwiOiJzaWdudXBAZ21haWwuY29tIiwidHlwZSI6InJlZnJlc2giLCJpYXQiOjE3OTY4MjgyMDgsImV4cCI6MTc5NzEyODIwOH0.Z39d-qlXKyj8TfB3jfCGvuntix73bM0DzWWsqUa8zdo"
        },
        description: "Tokens updated"
    })
    @ApiUnauthorizedResponse({example: {
        message: "Invalid or expired token",
        error: "Unauthorized",
        statusCode: 401
    }
    })
    @HttpCode(HttpStatus.OK)
    @Post("refreshTokens")
    refreshTokens(@Body() dto: RefreshTokensDto) {
        return this.authService.refreshTokens(dto);
    }

    @ApiOperation({ summary: "Remove current session" })
    @ApiOkResponse({})
    @ApiUnauthorizedResponse({
        example: {
            message: "Invalid or expired token",
            error: "Unauthorized",
            statusCode: 401
        }
    })
    @HttpCode(204)
    @Post("logout")
    logout(@Body() dto: RefreshTokensDto) {
        return this.authService.logout(dto);
    }
}
