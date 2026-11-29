import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { Roles } from 'src/common/decorators/roles.decorator';
import { Role } from 'src/common/enums/role.enum';
import { SmesService } from './smes.service';
import { CreateSmeDto } from './dto/create-sme.dto';
import { UpdateSmeDto } from './dto/update-sme.dto';
import { UpdateMySmeProfileDto } from './dto/update-my-sme-profile.dto';
import { ListSmesDto } from './dto/list-smes.dto';

interface AuthenticatedRequest extends Request {
  user: { id: string; email: string; roles: string[] };
}

@Controller()
export class SmesController {
  constructor(private readonly smes: SmesService) {}

  // ---- Public: shown while checking out a consultation --------------------

  /** Verified experts taking bookings for this service. */
  @Get('consultation-services/:id/smes')
  listForService(@Param('id', ParseUUIDPipe) id: string) {
    return this.smes.listForService(id);
  }

  /** One verified expert's public profile. */
  @Get('smes/:id')
  getPublic(@Param('id', ParseUUIDPipe) id: string) {
    return this.smes.getPublic(id);
  }

  // ---- The signed-in SME ---------------------------------------------------

  @Get('sme/profile')
  @UseGuards(JwtAuthGuard)
  getMine(@Req() req: AuthenticatedRequest) {
    return this.smes.getMine(req.user.id);
  }

  /** Headline, bio, languages and whether they're taking new bookings. */
  @Patch('sme/profile')
  @UseGuards(JwtAuthGuard)
  updateMine(
    @Body() dto: UpdateMySmeProfileDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.smes.updateMine(req.user.id, dto);
  }

  // ---- Admin ---------------------------------------------------------------

  @Get('admin/smes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  adminList(@Query() query: ListSmesDto) {
    return this.smes.adminList(query);
  }

  @Post('admin/smes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  adminCreate(@Body() dto: CreateSmeDto) {
    return this.smes.adminCreate(dto);
  }

  @Get('admin/smes/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  adminGet(@Param('id', ParseUUIDPipe) id: string) {
    return this.smes.adminGet(id);
  }

  @Patch('admin/smes/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  adminUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSmeDto,
  ) {
    return this.smes.adminUpdate(id, dto);
  }

  @Post('admin/smes/:id/verify')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  verify(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.smes.verify(id, req.user.id);
  }

  @Post('admin/smes/:id/suspend')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  suspend(@Param('id', ParseUUIDPipe) id: string) {
    return this.smes.suspend(id);
  }
}
