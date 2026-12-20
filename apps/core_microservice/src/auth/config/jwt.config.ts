import { registerAs } from "@nestjs/config";
import { plainToInstance, Transform, Type } from "class-transformer";
import { IsNotEmpty, IsString, MinLength, IsInt, Min, validateSync } from "class-validator";

export class JwtConfig{
    @Transform(({value}) => typeof value === "string" ? value.trim() : "")
    @IsString()
    @IsNotEmpty({ message: "JWT_ACCESS_SECRET cant be empty" })
    @MinLength(32, { message: "JWT_ACCESS_SECRET must be at least 32 characters long" })
    accessSecret!: string;

    @Transform(({value}) => typeof value === "string" ? value.trim() : "")
    @IsString()
    @IsNotEmpty({ message: "JWT_REFRESH_SECRET cant be empty" })
    @MinLength(32, { message: "JWT_REFRESH_SECRET must be at least 32 characters long" })
    refreshSecret!: string;

    @Type(() => Number)
    @IsInt({ message: "JWT_ACCESS_TTL must be integer" })
    @Min(1, { message: "JWT_ACCESS_TTL has to be positive" })
    accessTtl!: number;

    @Type(() => Number)
    @IsInt({ message: "JWT_REFRESH_TTL must be integer" })
    @Min(1, { message: "JWT_REFRESH_TTL must be positive" })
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
    if (errors.length > 0) {
        const messages = errors.map((error) => Object.values(error.constraints || {})).join("; ")
        throw new Error(`JWT CONFIG ERROR: ${messages}`);
    }
    
    if (config.accessSecret === config.refreshSecret) throw new Error("JWT CONFIG ERROR: INVALID SECRETS");
    
    return config;
}

export const jwtConfig = registerAs("JWT", (): JwtConfig => createJwtConfig());