import {
  Controller,
  Get,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DriveService, MAX_UPLOAD_BYTES } from './drive.service';

interface UploadedImage {
  buffer?: Buffer;
  mimetype?: string;
}

@Controller('drive')
export class DriveController {
  constructor(private readonly driveService: DriveService) {}

  @Get('files')
  list() {
    return this.driveService.list();
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }),
  )
  upload(@UploadedFile() file?: UploadedImage) {
    return this.driveService.save(file?.buffer, file?.mimetype ?? '');
  }

  @Get('files/:name')
  async file(@Param('name') name: string) {
    const file = await this.driveService.read(name);

    return new StreamableFile(file.body, {
      type: file.contentType,
      length: file.body.length,
    });
  }
}
