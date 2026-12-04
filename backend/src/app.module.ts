import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { DriveModule } from './drive/drive.module';
import { WeatherModule } from './weather/weather.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DriveModule,
    WeatherModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
