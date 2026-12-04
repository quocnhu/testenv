import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const EXTENSION_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

export interface DriveFileInfo {
  name: string;
  size: number;
  contentType: string;
  createdAt: string;
  url: string;
  backendPath: string;
}

interface StoredFile {
  body: Buffer;
  contentType: string;
}

@Injectable()
export class DriveService {
  private readonly directory = process.env.DRIVE_DIR?.trim()
    ? path.resolve(process.env.DRIVE_DIR.trim())
    : path.resolve(process.cwd(), 'drive');

  async list(): Promise<{ files: DriveFileInfo[] }> {
    await this.ensureDirectory();

    const entries = await fs.readdir(this.directory, { withFileTypes: true });
    const files = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && this.mimeFor(entry.name))
        .map(async (entry) => {
          const stats = await fs.stat(path.join(this.directory, entry.name));

          return this.toInfo(
            entry.name,
            stats.size,
            stats.mtime,
            this.mimeFor(entry.name) ?? 'application/octet-stream',
          );
        }),
    );

    files.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { files };
  }

  async save(
    body: Buffer | undefined,
    contentTypeHeader: string,
  ): Promise<DriveFileInfo> {
    if (!body || body.length === 0) {
      throw new BadRequestException(
        'No image received. Choose a PNG, JPEG, WebP, or GIF file.',
      );
    }

    const contentType = contentTypeHeader.split(';')[0].trim().toLowerCase();
    const extension = MIME_TO_EXTENSION[contentType];

    if (!extension) {
      throw new BadRequestException(
        `Unsupported image type: ${contentType || 'unknown'}`,
      );
    }

    if (body.length > MAX_UPLOAD_BYTES) {
      throw new PayloadTooLargeException(
        `Image is larger than ${MAX_UPLOAD_BYTES} bytes`,
      );
    }

    await this.ensureDirectory();

    const name = `image-${Date.now()}-${randomUUID().slice(0, 8)}.${extension}`;
    const filePath = path.join(this.directory, name);

    await fs.writeFile(filePath, body);

    const stats = await fs.stat(filePath);

    return this.toInfo(name, stats.size, stats.mtime, contentType);
  }

  async read(name: string): Promise<StoredFile> {
    if (!name || path.basename(name) !== name) {
      throw new NotFoundException('File not found');
    }

    let body: Buffer;

    try {
      body = await fs.readFile(path.join(this.directory, name));
    } catch {
      throw new NotFoundException('File not found');
    }

    return {
      body,
      contentType: this.mimeFor(name) ?? 'application/octet-stream',
    };
  }

  private async ensureDirectory(): Promise<void> {
    await fs.mkdir(this.directory, { recursive: true });
  }

  private mimeFor(name: string): string | undefined {
    return EXTENSION_TO_MIME[path.extname(name).slice(1).toLowerCase()];
  }

  private toInfo(
    name: string,
    size: number,
    modifiedAt: Date,
    contentType: string,
  ): DriveFileInfo {
    return {
      name,
      size,
      contentType,
      createdAt: modifiedAt.toISOString(),
      url: `/drive/${name}`,
      backendPath: `/drive/files/${name}`,
    };
  }
}
