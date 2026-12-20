import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsString } from "class-validator";


export class LoginDto{
    @ApiProperty({ example: "shelby67@gmail.com", description: "User email" })
    @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
    @IsNotEmpty({message: "Email cant be empty"})
    @IsEmail({}, { message: "Wrong email format" })
    email!: string;

    @ApiProperty({ example: "shelby123", description: "User password" })
    @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
    @IsNotEmpty({ message: "Password cant be empty" })
    @IsString({ message: "Wrong password format" })
    password!: string;
}