import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString } from "class-validator";

export class TokensDto {
    @ApiProperty({description: "Access token" , example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."})
    @IsNotEmpty({ message: "Access token cant be empty" })
    @IsString({ message: "Access token has to be string" })
    @Transform(({value}) => value.trim())
    accessToken!: string;

    @ApiProperty({description: "Refresh token" , example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."})
    @IsNotEmpty({ message: "Refresh token cant be empty" })
    @IsString({ message: "Refresh token has to be string" })
    @Transform(({value}) => value.trim())
    refreshToken!: string;
}