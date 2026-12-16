import { registerAs } from "@nestjs/config";
import { plainToInstance, Type } from "class-transformer";
import { IsNotEmpty, IsString, MinLength, IsInt, Min, validateSync } from "class-validator";

export class JwtConfig{
    @IsString()
    @IsNotEmpty({ message: "JWT_ACCESS_SECRET cant be empty" })
    @MinLength(32, { message: "JWT_ACCESS_SECRET must be at least 32 characters long" })
    accessSecret!: string;

    @IsString()
    @IsNotEmpty({ message: "JWT_REFRESH_SECRET cant be empty" })
    @MinLength(32, { message: "JWT_REFRESH_SECRET must be at least 32 characters long" })
    refreshSecret!: string;

    @Type(() => Number)
    @IsInt({ message: "JWT_ACCESS_TTL has to be integer" })
    @Min(1, { message: "JWT_ACCESS_TTL has to be > 0" })
    accessTtl!: number;

    @Type(() => Number)
    @IsInt({ message: "JWT_REFRESH_TTL has to be integer" })
    @Min(1, { message: "JWT_REFRESH_TTL has to be > 0" })
    refreshTtl!: number;
}

export function createJwtConfig() : JwtConfig {
    const config = plainToInstance(JwtConfig, {
        accessSecret: process.env.JWT_ACCESS_SECRET,
        refreshSecret: process.env.JWT_REFRESH_SECRET,
        accessTtl: process.env.JWT_ACCESS_TTL,
        refreshTtl: process.env.JWT_REFRESH_TTL,
    });

    const errors = validateSync(config, { skipMissingProperties: false });
    if (errors.length > 0) throw new Error("JWT CONFIG ERROR");
    
    if (config.accessSecret === config.refreshSecret) throw new Error("JWT CONFIG ERROR");
    
    return config;
}

export const jwtConfig = registerAs("JWT", (): JwtConfig => createJwtConfig());