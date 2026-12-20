import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { CreateUserDto } from "./dto/create-user.dto.js";
import * as bcrypt from "bcrypt";
import { UpdateUserDto } from "./dto/update-user.dto.js";
import { UsersSelect } from "./users.select.js";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  saltRounds = 10;

  async create(dto: CreateUserDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const normalizedPhone = dto.phone.trim();
    const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);
    return await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        passwordHash: passwordHash,
      },
      select: UsersSelect, //with phone
    });
  }

  async findAll(take = 10, skip = 0) {
    return await this.prisma.user.findMany({
      take: take,
      skip: skip,
      orderBy: { createdAt: "desc" },
      select: UsersSelect,
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: UsersSelect,
    });

    if (!user) throw new NotFoundException(`User with id ${id} not found`);

    return user;
  }

  async updateUser(id: string, dto: UpdateUserDto) {
    const data: {
      name?: string;
      email?: string;
      phone?: string;
      passwordHash?: string;
    } = {
      name: dto.name?.trim(),
      email: dto.email?.toLowerCase().trim(),
      phone: dto.phone?.trim(),
    };

    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, this.saltRounds);
    }

    return await this.prisma.user.update({
      where: { id },
      data: data,
      select: UsersSelect,
    });
  }

  async removeUser(id: string) {
    return await this.prisma.user.delete({
      where: { id },
      select: UsersSelect,
    });
  }
}
