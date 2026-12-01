import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { Roles } from 'src/common/decorators/roles.decorator';
import { Role } from 'src/common/enums/role.enum';
import { ConsultationServicesService } from './consultation-services.service';
import { CreateConsultationServiceDto } from './dto/create-consultation-service.dto';
import { UpdateConsultationServiceDto } from './dto/update-consultation-service.dto';
import { ListConsultationServicesDto } from './dto/list-consultation-services.dto';

/**
 * Admin management of consultation services. The public list stays at
 * GET consultation-services (active only) in ConsultationsController.
 */
@Controller('admin/consultation-services')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class ConsultationServicesController {
  constructor(private readonly services: ConsultationServicesService) {}

  @Get()
  list(@Query() query: ListConsultationServicesDto) {
    return this.services.list(query);
  }

  @Post()
  create(@Body() dto: CreateConsultationServiceDto) {
    return this.services.create(dto);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.services.get(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConsultationServiceDto,
  ) {
    return this.services.update(id, dto);
  }

  @Post(':id/activate')
  activate(@Param('id', ParseUUIDPipe) id: string) {
    return this.services.update(id, { is_active: true });
  }

  @Post(':id/deactivate')
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.services.update(id, { is_active: false });
  }

  /** Only for services that were never booked; otherwise deactivate. */
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.services.remove(id);
  }
}
