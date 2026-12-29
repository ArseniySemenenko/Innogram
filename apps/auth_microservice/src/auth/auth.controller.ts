import { Body, Controller, HttpCode, HttpStatus, Post, Get, UseGuards, Req, Res, Inject, UnauthorizedException} from '@nestjs/common';
import { LoginDto } from './dto/login.dto.js';
import { AuthService } from './auth.service.js';
import { ApiConflictResponse, ApiOkResponse, ApiOperation, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { TokensDto } from './dto/tokens.dto.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import { GoogleUserDto } from './dto/google-user.dto.js';
import { ConfigService } from '@nestjs/config';
import type { ConfigType } from '@nestjs/config';
import type { Response , Request } from 'express';
import { jwtConfig } from './config/jwt.config.js';
import { OauthGoogleService } from './oauth-google/oauth-google.service.js';

@Controller('auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        private readonly configService: ConfigService,
        @Inject(jwtConfig.KEY)
        private readonly config: ConfigType<typeof jwtConfig>,
        private readonly oauthGoogle: OauthGoogleService,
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
    async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
        const tokens = await this.authService.login(dto);
        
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
    @Post("signup")
    async signup(@Body() dto: CreateUserDto, @Res({ passthrough: true }) res: Response) {
        const tokens = await this.authService.signup(dto);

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
    @HttpCode(HttpStatus.OK)
    @Post("refreshTokens")
    async refreshTokens(@Req() req: Request , @Res({passthrough: true}) res: Response) {
        const refreshToken = req.cookies?.["refreshToken"];

        if (typeof refreshToken !== 'string' || !refreshToken) {
            throw new UnauthorizedException('Refresh token is missing');
        }
        const tokens = await this.authService.refreshTokens({ refreshToken } as RefreshTokensDto); 
    
            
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
    @Post("logout")
    async logout(@Req() req: Request, @Res({passthrough: true}) res: Response) {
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
                maxAge: this.config.accessTtl * 1000,
            })

            res.clearCookie("refreshToken", {
                httpOnly: true,
                secure: true,
                sameSite: 'lax',
                path: "/auth",
                maxAge: this.config.refreshTtl * 1000,
            })
        }
    }

    @ApiOperation({ summary: "Start Google OAuth 2.0 auth" })
    @UseGuards(GoogleAuthGuard)
    @Get('google')
    googleAuth() { }


    @ApiOperation({ summary: "Start Google OAuth 2.0 auth" })
    @UseGuards(GoogleAuthGuard)
    @Get('google/callback')
    async googleAuthCallback(@Req() req: Request , @Res() res: Response) {
        const user = req.user as GoogleUserDto;
        const tokens = await this.oauthGoogle.googleLogin(user);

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
        res.redirect(this.configService.getOrThrow<string>('GOOGLE_AUTH_SUCCESS_REDIRECT'));
    }
}
