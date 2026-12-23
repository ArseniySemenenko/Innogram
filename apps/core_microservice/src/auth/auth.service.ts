import { HttpException, Injectable } from '@nestjs/common';
import { LoginDto } from './dto/login.dto.js';
import { firstValueFrom} from "rxjs";
import { HttpService } from '@nestjs/axios';
import { AxiosError } from "axios";
import { TokensDto } from './dto/tokens.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { RefreshTokensDto } from './dto/refresh-tokens.dto.js';
import { ValidateAccessTokenDto } from './dto/validate-access-token.dto.js';
import { ValidUserDto } from './dto/valid-user.dto.js';


@Injectable()
export class AuthService {

    constructor(
        private readonly axios: HttpService,
        
    ){}

    async validateSession(dto: ValidateAccessTokenDto) {
        try {
            const { data }: {data: ValidUserDto}= await firstValueFrom(
                this.axios.post("/internal/auth/validate", dto),
            );
            
            return {
                data
            };
        } catch (error) {
            if (error instanceof AxiosError) {
                throw new Error(
                    `Auth Service Error: ${error.message}`
                )
            }
            throw error;
        }
    }
    
    async login(dto: LoginDto): Promise<TokensDto> {
        try {
            const { data }: {data: TokensDto}= await firstValueFrom(
                this.axios.post("/internal/auth/login", dto),
            );
            
            return {
                accessToken: data.accessToken,
                refreshToken: data.refreshToken,
            };
        } catch (error) {
            if (error instanceof AxiosError) {
                throw new Error(
                    `Auth Service Error: ${error.message}`
                )
            }
            throw error;
        }
    }

    async signup(dto: CreateUserDto) {
        try {
            const { data }: {data: TokensDto}= await firstValueFrom(
                this.axios.post("/internal/auth/signup", dto),
            );
            
            return {
                accessToken: data.accessToken,
                refreshToken: data.refreshToken,
            };
        } catch (error) {
            if (error instanceof AxiosError) {
                throw new Error(
                    `Auth Service Error: ${error.message}`
                )
            }
            throw error;
        }
    }

    async refreshTokens(dto: RefreshTokensDto) {
        try {
            const { data }: {data: TokensDto}= await firstValueFrom(
                this.axios.post("/internal/auth/refreshTokens", dto),
            );
            
            return {
                accessToken: data.accessToken,
                refreshToken: data.refreshToken,
            };
        } catch (error) {
            if (error instanceof AxiosError) {
                throw new Error(
                    `Auth Service Error: ${error.message}`
                )
            }
            throw error;
        }
    }

    async logout(dto: RefreshTokensDto) {
        try {
            const { data }: {data: TokensDto}= await firstValueFrom(
                this.axios.post("/internal/auth/logout", dto),
            );
            return data;
            
        } catch (error) {
            if (error instanceof AxiosError) {
                throw new Error(
                    `Auth Service Error: ${error.message}`
                )
            }
            throw error;
        }
    }

    async googleAuth() {
        const res = await firstValueFrom(
            this.axios.get("/internal/auth/google", {
                maxRedirects: 0,
            }),
        );

        if (res.status >= 400) throw new HttpException(res.data, res.status);
        if (!res.headers.location) throw new HttpException("Google auth URL missing" , 502);
        
        return res.headers.location;
    }

    async googleCallback(query: string): Promise<TokensDto> {
        const res = await firstValueFrom(
            this.axios.get<TokensDto>(
                `/internal/auth/google/callback${query}`,
            ),
        );

        if (res.status >= 400) throw new HttpException(res.data, res.status);

        return {
            accessToken: res.data.accessToken,
            refreshToken: res.data.refreshToken,
        };
    }
}
