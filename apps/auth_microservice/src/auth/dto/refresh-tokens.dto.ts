import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString } from "class-validator";
import { Transform } from "class-transformer";

export class RefreshTokensDto{
    @ApiProperty({description: "Refresh token" , example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."})
    @IsNotEmpty({ message: "Refresh token cant be empty" })
    @IsString({ message: "Refresh token has to be string" })
    @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
    refreshToken!: string;
}