import { Body, Controller, HttpCode, HttpStatus, Post, Get, UseGuards, Req} from '@nestjs/common';
import { LoginDto } from './dto/login.dto.js';
import { AuthService } from './auth.service.js';
import { ApiConflictResponse, ApiOkResponse, ApiOperation, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { TokensDto } from './dto/tokens.dto.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import { GoogleUserDto } from './dto/google-user.dto.js';
import type { Request } from 'express';
import { ValidateAccessTokenDto } from './dto/validate-access-token.dto.js';
import { ValidUserDto } from './dto/valid-user.dto.js';


@Controller('/internal/auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
    ) { }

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
        }
    })
    @Post("login")
    @HttpCode(HttpStatus.OK)
    async login(@Body() dto: LoginDto) {
        const tokens = await this.authService.login(dto);
        return tokens;
    }


    @ApiOperation({
        summary: "Validate session by access token"
    })
    @ApiOkResponse({
        type: ValidUserDto,
        description: "Access token is valid"
    })
    @ApiUnauthorizedResponse({
        example: {
            message: "Invalid or expire token",
            error: "Unauthorized",
            statusCode: 401,
        },
        description: "Invalid access token",
    })
    @HttpCode(HttpStatus.OK)
    @Post("validate")
    async validateSession(@Body() dto: ValidateAccessTokenDto) {
        return this.authService.validateSession(dto);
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
        }
    })
    @Post("signup")
    async signup(@Body() dto: CreateUserDto) {
        const tokens = await this.authService.signup(dto);
        return tokens;
    }

    @ApiOperation({ summary: "Refresh access and refresh tokens" })
    @ApiOkResponse({
        type: TokensDto, example: {
            accessToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXhkcHZtYzUwMDAxMDFxd3ozOXZndmMxIiwiZW1haWwiOiJzaWdudXBAZ21haWwuY29tIiwidHlwZSI6ImFjY2VzcyIsImlhdCI6MTc5NjgyODIwOCwiZXhwIjoxNzk2ODI5MTA4fQ.ddYImScQxnlJwODwHWoLPxJGdzuC4fuOUyMRbuVM5KE",
            refreshToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbXhkcHZtYzUwMDAxMDFxd3ozOXZndmMxIiwiZW1haWwiOiJzaWdudXBAZ21haWwuY29tIiwidHlwZSI6InJlZnJlc2giLCJpYXQiOjE3OTY4MjgyMDgsImV4cCI6MTc5NzEyODIwOH0.Z39d-qlXKyj8TfB3jfCGvuntix73bM0DzWWsqUa8zdo"
        },
        description: "Tokens updated"
    })
    @ApiUnauthorizedResponse({
        example: {
            message: "Invalid or expired token",
            error: "Unauthorized",
            statusCode: 401
        }
    })
    @HttpCode(HttpStatus.OK)
    @Post("refreshTokens")
    async refreshTokens(@Body() dto: RefreshTokensDto) {
        const tokens = await this.authService.refreshTokens(dto);
        return tokens;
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
    async logout(@Body() dto: RefreshTokensDto) {
        return this.authService.logout(dto);
    }

    @ApiOperation({ summary: "Start Google OAuth 2.0 auth" })
    @UseGuards(GoogleAuthGuard)
    @Get('google')
    googleAuth() { }


    @ApiOperation({ summary: "Start Google OAuth 2.0 auth" })
    @UseGuards(GoogleAuthGuard)
    @Get('google/callback')
    async googleAuthCallback(@Req() req: Request) {
        const user = req.user as GoogleUserDto;
        return await this.authService.googleLogin(user);
    }
}
