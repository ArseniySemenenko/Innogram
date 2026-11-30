import { ApiProperty } from "@nestjs/swagger";
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  MinLength,
} from "class-validator";

export class UpdateUserDto {
  @ApiProperty({ example: "Tomas Shelby", description: "User name" })
  @IsString()
  @IsOptional()
  @IsNotEmpty({ message: "Name cant be empty" })
  name!: string;

  @ApiProperty({ example: "shelby123@mail.com", description: "User email" })
  @IsEmail({}, { message: "Wrong email format" })
  @IsOptional()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({ example: "+375259217460", description: "User phone number" })
  @IsPhoneNumber(undefined, { message: "Wrong phone number" })
  @IsOptional()
  @IsNotEmpty()
  phone!: string;

  @ApiProperty({
    example: "12345678",
    description: "User password",
    minLength: 8,
  })
  @IsString()
  @IsOptional()
  @MinLength(8, { message: "Password has to include more then 7" })
  password?: string;
}
