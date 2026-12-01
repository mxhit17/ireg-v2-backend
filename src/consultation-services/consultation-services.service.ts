import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import {
  consultation_status,
  sme_verification_status,
} from 'src/generated/prisma/enums';
import { CreateConsultationServiceDto } from './dto/create-consultation-service.dto';
import { UpdateConsultationServiceDto } from './dto/update-consultation-service.dto';
import { ListConsultationServicesDto } from './dto/list-consultation-services.dto';

/** Bookings that are still running (or waiting to). */
const OPEN_STATUSES = [
  consultation_status.PENDING_PAYMENT,
  consultation_status.PAID,
  consultation_status.ASSIGNED,
  consultation_status.ONGOING,
];

const adminSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  price: true,
  currency: true,
  duration_days: true,
  is_active: true,
  created_at: true,
  updated_at: true,
  _count: {
    select: {
      consultations: true,
      sme_services: true,
    },
  },
} satisfies Prisma.consultation_servicesSelect;

type AdminRow = Prisma.consultation_servicesGetPayload<{
  select: typeof adminSelect;
}>;

/** "Chartered Accountant (CA)" → "chartered-accountant-ca" */
export function slugify(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 200) || 'service'
  );
}

@Injectable()
export class ConsultationServicesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every service (or only active/inactive), with expert and booking counts. */
  async list(query: ListConsultationServicesDto) {
    const where: Prisma.consultation_servicesWhereInput =
      query.status === 'all' ? {} : { is_active: query.status === 'active' };
    const rows = await this.prisma.consultation_services.findMany({
      where,
      select: adminSelect,
      orderBy: [{ is_active: 'desc' }, { created_at: 'asc' }],
    });
    return this.withStats(rows);
  }

  async get(id: string) {
    const row = await this.prisma.consultation_services.findUnique({
      where: { id },
      select: adminSelect,
    });
    if (!row) throw new NotFoundException('Consultation service not found.');
    const [withStats] = await this.withStats([row]);
    return withStats;
  }

  async create(dto: CreateConsultationServiceDto) {
    if (!dto.name) throw new BadRequestException('name is required.');
    if (dto.price === undefined)
      throw new BadRequestException('price is required.');

    const slug = dto.slug ?? (await this.freeSlug(slugify(dto.name)));
    try {
      const row = await this.prisma.consultation_services.create({
        data: {
          name: dto.name,
          slug,
          description: dto.description ?? null,
          price: dto.price,
          currency: dto.currency ?? 'INR',
          duration_days: dto.duration_days ?? 7,
          is_active: dto.is_active ?? true,
        },
        select: { id: true },
      });
      return this.get(row.id);
    } catch (error) {
      throw this.slugConflict(error);
    }
  }

  /**
   * Price/duration changes apply to new bookings only: each consultation keeps
   * the amount it was booked at.
   */
  async update(id: string, dto: UpdateConsultationServiceDto) {
    await this.get(id);
    if (dto.name === '') throw new BadRequestException('name cannot be empty.');
    try {
      await this.prisma.consultation_services.update({
        where: { id },
        data: {
          name: dto.name,
          slug: dto.slug,
          description: dto.description,
          price: dto.price,
          currency: dto.currency,
          duration_days: dto.duration_days,
          is_active: dto.is_active,
        },
      });
    } catch (error) {
      throw this.slugConflict(error);
    }
    return this.get(id);
  }

  /**
   * Hard delete, only for a service that was never booked (expert links go
   * with it). Anything with bookings should be deactivated instead.
   */
  async remove(id: string) {
    const service = await this.get(id);
    if (service.stats.consultations > 0)
      throw new ConflictException(
        'This service has bookings, so it can only be deactivated, not deleted.',
      );
    try {
      await this.prisma.consultation_services.delete({ where: { id } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      )
        throw new ConflictException(
          'This service has bookings, so it can only be deactivated, not deleted.',
        );
      throw error;
    }
    return { id, deleted: true };
  }

  // -------------------------------------------------------------------------

  private async withStats(rows: AdminRow[]) {
    const ids = rows.map((r) => r.id);
    if (!ids.length) return [];
    const [verified, open] = await Promise.all([
      this.prisma.sme_services.groupBy({
        by: ['service_id'],
        where: {
          service_id: { in: ids },
          sme_profiles: {
            deleted_at: null,
            verification_status: sme_verification_status.VERIFIED,
          },
        },
        _count: { _all: true },
      }),
      this.prisma.consultations.groupBy({
        by: ['service_id'],
        where: { service_id: { in: ids }, status: { in: OPEN_STATUSES } },
        _count: { _all: true },
      }),
    ]);
    const count = (
      list: { service_id: string; _count: { _all: number } }[],
      id: string,
    ) => list.find((x) => x.service_id === id)?._count._all ?? 0;

    return rows.map(({ _count, ...r }) => ({
      ...r,
      stats: {
        experts: _count.sme_services,
        verified_experts: count(verified, r.id),
        consultations: _count.consultations,
        open_consultations: count(open, r.id),
      },
    }));
  }

  /** "lawyer" → "lawyer-2" if taken. */
  private async freeSlug(base: string) {
    const taken = await this.prisma.consultation_services.findMany({
      where: { slug: { startsWith: base } },
      select: { slug: true },
    });
    const used = new Set(taken.map((t) => t.slug));
    if (!used.has(base)) return base;
    for (let i = 2; ; i++) {
      const candidate = `${base}-${i}`;
      if (!used.has(candidate)) return candidate;
    }
  }

  private slugConflict(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    )
      return new ConflictException(
        'Another service already uses that slug. Choose a different one.',
      );
    return error;
  }
}
