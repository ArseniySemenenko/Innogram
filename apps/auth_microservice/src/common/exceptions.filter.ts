import { ArgumentsHost, BadRequestException, Catch, ConflictException, NotFoundException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/client";

@Catch()
export class ExceptionsFilter extends BaseExceptionFilter{
    catch(exception: any, host: ArgumentsHost): void {
        if (exception instanceof PrismaClientKnownRequestError) {
            switch (exception.code) {
                case "P2002":
                    return super.catch(new ConflictException("Resource already exists"), host);
                case "P2025":
                    return super.catch(new NotFoundException("Resource not found"), host);
                case "P2003":
                    return super.catch(new BadRequestException("Related resource dont exist"), host)
            }
        }

        super.catch(exception, host);
    }
}