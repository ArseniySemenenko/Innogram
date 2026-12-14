import { registerAs } from "@nestjs/config";
import { plainToInstance, Type } from "class-transformer";
import { IsNotEmpty, IsString, MinLength, IsInt, Min, validateSync } from "class-validator";

export class JwtConfig{
    @IsString()
    @IsNotEmpty({ message: "JWT_ACCESS_SECRET cant be empty" })
    @MinLength(10, { message: "JWT_ACCESS_SECRET cant be shorter then 10" })
    accessSecret!: string;

    @IsString()
    @IsNotEmpty({ message: "JWT_REFRESH_SECRET cant be empty" })
    @MinLength(10, { message: "JWT_REFRESH_SECRET cant be shorter then 10" })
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

export const jwtConfig = registerAs("JWT", (): JwtConfig => {
    const config = plainToInstance(JwtConfig, {
        accessSecret: process.env.JWT_ACCESS_SECRET,
        refreshSecret: process.env.JWT_REFRESH_SECRET,
        accessTtlSeconds: process.env.JWT_ACCESS_TTL_SECONDS,
        refreshTtlSeconds: process.env.JWT_REFRESH_TTL_SECONDS,
    });

    if (config.accessSecret === config.refreshSecret) throw new Error("JWT CONFIG ERROR: ACCESS SECRET CANT BE SAME AS REFRESH SECRET");
    
    const errors = validateSync(config, { skipMissingProperties: false });
    if (errors.length > 0) throw new Error("JWT CONFIG ERROR: ACCESS SECRET CANT BE SAME AS REFRESH SECRET");

    return config;
});