import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString } from "class-validator";

export class ValidateAccessTokenDto{
    @ApiProperty({
        description: "Access token from client",
        example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    })
    @Transform((({ value }) => typeof value === "string" ? value.trim() : value))
    @IsNotEmpty({ message: "Access token cant be empty" })
    @IsString({message: "Access token has to be string"})
    accessToken!: string;
}