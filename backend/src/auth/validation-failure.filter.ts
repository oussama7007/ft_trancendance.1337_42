import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';

@Catch(BadRequestException)
export class ValidationFailureFilter implements ExceptionFilter {
    catch(exception: BadRequestException, host: ArgumentsHost) { //  host -> bach nweslo mnin tsiftat had request , argumenthost kaykhelik twsel l http o t3amel m3a response o request
        const body = exception.getResponse();
        const details: { message?: unknown } =
            typeof body === 'object' && body !== null ? body : {};
        const message = Array.isArray(details.message)
            ? details.message[0]
            : details.message;

        host.switchToHttp().getResponse<Response>().status(HttpStatus.OK).json({
            ok: false,
            status: HttpStatus.BAD_REQUEST,
            code: 'INVALID_REQUEST',
            message: typeof message === 'string' ? message : exception.message,
        });
    }
}
