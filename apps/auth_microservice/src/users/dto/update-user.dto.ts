import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEmail,
  IsNotEmpty,
  ValidateIf,
  IsPhoneNumber,
  IsString,
  MinLength,
} from "class-validator";
import { Transform } from "class-transformer";

export class UpdateUserDto {
  @ApiPropertyOptional({ example: "Tomas Shelby", description: "User name" })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: "Name cant be empty" })
  name?: string;

  @ApiPropertyOptional({
    example: "shelby123@mail.com",
    description: "User email",
  })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsEmail({}, { message: "Wrong email format" })
  @IsNotEmpty()
  email?: string;

  @ApiPropertyOptional({
    example: "+375259217460",
    description: "User phone number",
  })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsPhoneNumber(undefined, { message: "Wrong phone number" })
  @IsNotEmpty()
  phone?: string;

  @ApiPropertyOptional({
    example: "12345678",
    description: "User password",
    minLength: 8,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @MinLength(8, { message: "Password has to include more then 7" })
  password?: string;
}
