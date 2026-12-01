import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { ConsultationServicesController } from './consultation-services.controller';
import { ConsultationServicesService } from './consultation-services.service';

@Module({
  imports: [PrismaModule],
  controllers: [ConsultationServicesController],
  providers: [ConsultationServicesService],
})
export class ConsultationServicesModule {}
