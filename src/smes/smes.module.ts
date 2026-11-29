import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { SmesController } from './smes.controller';
import { SmesService } from './smes.service';

@Module({
  imports: [PrismaModule],
  controllers: [SmesController],
  providers: [SmesService],
  exports: [SmesService],
})
export class SmesModule {}
