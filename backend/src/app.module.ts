import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { DriveModule } from './drive/drive.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), DriveModule],
  controllers: [AppController],
})
export class AppModule {}
