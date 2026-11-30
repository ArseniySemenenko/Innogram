import { ApiProperty } from "@nestjs/swagger";
import { IsInt, IsOptional, Min, Max } from "class-validator";

export class GetUsersDto {
  @ApiProperty({ example: 1, description: "Take first X users" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  take?: number;

  @ApiProperty({ example: 1, description: "Skip first X users" })
  @IsOptional()
  @IsInt()
  @Min(1)
  skip?: number;
}
