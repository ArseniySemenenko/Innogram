import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Get, Req, Res, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import type { Request , Response } from 'express';
import { TokensDto } from './dto/tokens.dto.js';
import { jwtConfig } from './config/jwt.config.js';
import type { ConfigType } from '@nestjs/config';
import { CreateUserDto } from './dto/create-user.dto.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import { ConfigService } from '@nestjs/config';
import { ApiConflictResponse, ApiInternalServerErrorResponse, ApiOkResponse, ApiOperation, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ValidateAccessTokenDto } from './dto/validate-access-token.dto.js';
import { Public } from './decorators/public.decorator.js';
import { ValidUserDto } from './dto/valid-user.dto.js';

@Controller('auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        @Inject(jwtConfig.KEY)
        private readonly config: ConfigType<typeof jwtConfig>,
        private readonly configService: ConfigService,
    ) { }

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
    @Public()
    @Post("/validate")
    async validateSession(@Body() dto: ValidateAccessTokenDto) {
        return this.authService.validateSession(dto);
    }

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
    @Public()
    @Post("login")
    @HttpCode(HttpStatus.OK)
    async login(@Body() dto: LoginDto , @Res({passthrough: true}) res: Response) {
        const tokens: TokensDto = await this.authService.login(dto);

        res.cookie("accessToken", tokens.accessToken, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            path: "/",
            maxAge: this.config.accessTtl * 1000,
        });

        res.cookie("refreshToken", tokens.refreshToken, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            path: "/auth",
            maxAge: this.config.refreshTtl * 1000,
        });

        return tokens;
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
    @Public()
    @Post("signup")
    async signup(@Body() dto: CreateUserDto, @Res({ passthrough: true }) res: Response) {
        const tokens: TokensDto = await this.authService.signup(dto);
        
        res.cookie("accessToken", tokens.accessToken, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            path: "/",
            maxAge: this.config.accessTtl * 1000,
        });

        res.cookie("refreshToken", tokens.refreshToken, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            path: "/auth",
            maxAge: this.config.refreshTtl * 1000,
        });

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
    @Public()
    @Post("refreshTokens")
    async refreshTokens(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const refreshToken: string = req.cookies?.["refreshToken"];
        if (!refreshToken || typeof refreshToken !== "string") throw new UnauthorizedException("Invalid refresh token");
        
        const tokens = await this.authService.refreshTokens({ refreshToken: refreshToken });

        res.cookie("accessToken", tokens.accessToken, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            path: "/",
            maxAge: this.config.accessTtl * 1000,
        });

        res.cookie("refreshToken", tokens.refreshToken, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            path: "/auth",
            maxAge: this.config.refreshTtl * 1000,
        });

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
    @Public()
    @Post("logout")
    async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const refreshToken = req.cookies?.["refreshToken"];

        try {
            if (!refreshToken || typeof refreshToken !== "string") throw new UnauthorizedException("Invalid refresh token");
            await this.authService.logout({ refreshToken } as RefreshTokensDto);
        }
        finally {
            res.clearCookie("accessToken", {
                httpOnly: true,
                secure: true,
                sameSite: 'lax',
                path: "/",
            })

            res.clearCookie("refreshToken", {
                httpOnly: true,
                secure: true,
                sameSite: 'lax',
                path: "/auth",
            })
        }
    }

    @ApiOperation({ summary: "Start Google OAuth 2.0 auth" })
    @Public()
    @Get("google")
    async googleAuth(@Res() res: Response) {
        const url = await this.authService.googleAuth();
        res.redirect(url);
    }

    @ApiOperation({ summary: "Start Google OAuth 2.0 auth" })
    @ApiInternalServerErrorResponse({
        example: {
            message: "Google auth URL missing",
            statusCode: 502,
        },
        description: "Google provider login error",
    })
    @Public()
    @Get("/google/callback")
    async googleCallback(@Req() req: Request , @Res() res: Response) {
        const index = req.originalUrl.indexOf("?");
        const query = index === -1 ? "" : req.originalUrl.slice(index);

        const tokens = await this.authService.googleCallback(query);

        res.cookie("accessToken", tokens.accessToken, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            path: "/",
            maxAge: this.config.accessTtl * 1000,
        });

        res.cookie("refreshToken", tokens.refreshToken, {
            httpOnly: true,
            secure: true,
            sameSite: 'lax',
            path: "/auth",
            maxAge: this.config.refreshTtl * 1000,
        });

        res.redirect(this.configService.getOrThrow<string>("GOOGLE_AUTH_SUCCESS_REDIRECT"));
    }
}
