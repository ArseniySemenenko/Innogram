import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, IsEmail } from "class-validator";

export class GoogleUserDto {
    @ApiProperty({ description: "Google user id" })
    @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
    @IsNotEmpty({ message: "Id cant be empty" })
    @IsString({message: "Id must be string"})
    id!: string;

    @ApiProperty({ example: "shelby67@gmail.com", description: "User email" })
    @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
    @IsNotEmpty({message: "Email cant be empty"})
    @IsEmail({}, { message: "Wrong email format" })
    email!: string;

    @ApiProperty({ example: "Tomas Shelby", description: "User name" })
    @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
    @IsString()
    @IsNotEmpty({ message: "Name cant be empty" })
    name!: string;
}