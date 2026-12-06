import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { diskStorage } from 'multer';

export const UPLOADS_FOLDER = 'uploads';
export const MAX_UPLOAD_FILES = 9;

const MAX_FILE_SIZE = 52428800; // 50MB bl bytes
const DAILY_UPLOAD_LIMIT = 1024 * 1024 * 1024;
const uploadedToday = new Map<string, number>();

const EXTENSION_BY_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
};

export const uploadOptions = {
  storage: diskStorage({
    destination: UPLOADS_FOLDER,
    filename: (_request, file, done) => {
      done(null, randomUUID() + EXTENSION_BY_TYPE[file.mimetype]);
    },
  }),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (
    request: { user?: { sub: number } },
    file: { mimetype: string },
    done: (error: Error | null, accept: boolean) => void,
  ) => {
    if ((uploadedToday.get(todayKey(request.user!.sub)) ?? 0) >= DAILY_UPLOAD_LIMIT) {
      done(new HttpException('You uploaded too much today', HttpStatus.TOO_MANY_REQUESTS), false);
    } else if (file.mimetype in EXTENSION_BY_TYPE) {
      done(null, true);
    } else {
      done(new BadRequestException('Only JPG, PNG, WEBP and MP4 files are allowed'), false);
    }
  },
};

export function uploadsBaseUrl() {
  return `${process.env.PUBLIC_API_URL}/${UPLOADS_FOLDER}/`;
}

function todayKey(userId: number) {
  return `${userId}:${new Date().toISOString().slice(0, 10)}`;
}

export function countUpload(userId: number, bytes: number) {
  const key = todayKey(userId);
  const today = key.split(':')[1];

  for (const oldKey of uploadedToday.keys()) {
    if (!oldKey.endsWith(today)) {
      uploadedToday.delete(oldKey);
    }
  }

  uploadedToday.set(key, (uploadedToday.get(key) ?? 0) + bytes);
}
