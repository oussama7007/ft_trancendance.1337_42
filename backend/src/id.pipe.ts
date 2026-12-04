import { ArgumentMetadata, BadRequestException, Injectable, ParseIntPipe } from '@nestjs/common';

const MAX_ID = 2147483647;

// a number id that fits in the database
@Injectable()
export class IdPipe extends ParseIntPipe
{
    async transform(value: string, metadata: ArgumentMetadata): Promise<number>
    {
        const id = (await super.transform(value, metadata)) as number;
        if (id > MAX_ID)
            throw new BadRequestException('Invalid id');
        return id;
    }
}
