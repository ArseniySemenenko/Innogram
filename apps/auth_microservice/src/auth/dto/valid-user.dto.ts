import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString } from "class-validator";

export class ValidUserDto{
    @ApiProperty({
        description: "User id",
        example: "cmxhdpvmc50000101qwz039vgm1",
    })
    @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
    @IsString({ message: "User id has to be string" })
    @IsNotEmpty({message: "User id cant be empty"})
    userId!: string;

    @ApiProperty({
        description: "User id",
        example: "cmxhdpvmc50000101qwz039vgm1",
    })
    @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
    @IsString({ message: "User id has to be string" })
    @IsNotEmpty({message: "User id cant be empty"})
    email!: string;
}