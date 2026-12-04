import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  root() {
    return { message: 'Hello World from NestJS' };
  }

  @Get('hello')
  hello() {
    return {
      message: 'Hello World from NestJS 👋',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('countdown')
  countdown() {
    const durationSeconds = 10 * 60;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationSeconds * 1000);

    return {
      label: 'Booking hold expires in',
      durationSeconds,
      serverTime: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };
  }
}
