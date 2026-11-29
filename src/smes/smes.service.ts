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
import { paginate } from 'src/common/pagination/pagination.util';
import { CreateSmeDto } from './dto/create-sme.dto';
import { UpdateSmeDto } from './dto/update-sme.dto';
import { UpdateMySmeProfileDto } from './dto/update-my-sme-profile.dto';
import { ListSmesDto } from './dto/list-smes.dto';

/** Verified, taking bookings, not deleted, account active. */
export const bookableSmeWhere = {
  deleted_at: null,
  verification_status: sme_verification_status.VERIFIED,
  is_accepting_consultations: true,
  users: { deleted_at: null, status: 'ACTIVE' as const },
} satisfies Prisma.sme_profilesWhereInput;

const serviceSelect = {
  consultation_services: { select: { id: true, name: true, slug: true } },
} as const;

/** Everything a user may see: no email, phone or registration details. */
const publicSelect = {
  user_id: true,
  headline: true,
  bio: true,
  years_of_experience: true,
  qualifications: true,
  specializations: true,
  languages: true,
  city: true,
  state: true,
  verification_status: true,
  is_accepting_consultations: true,
  users: {
    select: {
      name: true,
      profile_image_url: true,
      _count: {
        select: {
          consultations_consultations_sme_idTousers: {
            where: { status: consultation_status.COMPLETED },
          },
        },
      },
    },
  },
  sme_services: {
    select: serviceSelect,
    orderBy: { created_at: 'asc' },
  },
} satisfies Prisma.sme_profilesSelect;

/** Admin (and the SME themselves): the full record. */
const fullSelect = {
  ...publicSelect,
  registration_authority: true,
  registration_number: true,
  verified_at: true,
  created_at: true,
  updated_at: true,
  users: {
    select: {
      ...publicSelect.users.select,
      email: true,
      phone: true,
      status: true,
    },
  },
  verifier: { select: { id: true, name: true } },
} satisfies Prisma.sme_profilesSelect;

type PublicRow = Prisma.sme_profilesGetPayload<{ select: typeof publicSelect }>;
type FullRow = Prisma.sme_profilesGetPayload<{ select: typeof fullSelect }>;

function toPublic(row: PublicRow) {
  return {
    id: row.user_id,
    name: row.users.name,
    profile_image_url: row.users.profile_image_url,
    headline: row.headline,
    bio: row.bio,
    years_of_experience: row.years_of_experience,
    qualifications: row.qualifications,
    specializations: row.specializations,
    languages: row.languages,
    city: row.city,
    state: row.state,
    is_verified: row.verification_status === sme_verification_status.VERIFIED,
    is_accepting_consultations: row.is_accepting_consultations,
    completed_consultations:
      row.users._count.consultations_consultations_sme_idTousers,
    services: row.sme_services.map((s) => s.consultation_services),
  };
}

function toFull(row: FullRow) {
  return {
    ...toPublic(row),
    email: row.users.email,
    phone: row.users.phone,
    user_status: row.users.status,
    verification_status: row.verification_status,
    verified_at: row.verified_at,
    verified_by: row.verifier,
    registration_authority: row.registration_authority,
    registration_number: row.registration_number,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Optional text: undefined = leave alone, null = clear. */
const text = (v: string | null | undefined) => v;
/** Lists are NOT NULL in the DB: null means "empty". */
const list = (v: string[] | null | undefined) =>
  v === undefined ? undefined : (v ?? []);

@Injectable()
export class SmesService {
  constructor(private readonly prisma: PrismaService) {}

  // -------------------------------------------------------------------------
  // Public
  // -------------------------------------------------------------------------

  /** Experts a user can pick when booking this service. */
  async listForService(serviceId: string) {
    const service = await this.prisma.consultation_services.findFirst({
      where: { id: serviceId, is_active: true },
      select: { id: true },
    });
    if (!service)
      throw new NotFoundException('Consultation service not found.');

    const rows = await this.prisma.sme_profiles.findMany({
      where: {
        ...bookableSmeWhere,
        sme_services: { some: { service_id: serviceId } },
      },
      select: publicSelect,
      orderBy: [
        { years_of_experience: { sort: 'desc', nulls: 'last' } },
        { users: { name: 'asc' } },
      ],
    });
    return rows.map(toPublic);
  }

  /** One verified expert's public profile. */
  async getPublic(id: string) {
    const row = await this.prisma.sme_profiles.findFirst({
      where: {
        user_id: id,
        deleted_at: null,
        verification_status: sme_verification_status.VERIFIED,
        users: { deleted_at: null, status: 'ACTIVE' },
      },
      select: publicSelect,
    });
    if (!row) throw new NotFoundException('Expert not found.');
    return toPublic(row);
  }

  /**
   * Throws unless this SME can be booked for this service — verified, taking
   * bookings and offering it. (The DB trigger also blocks a mismatched service.)
   */
  async assertBookable(smeId: string, serviceId: string, serviceName: string) {
    const row = await this.prisma.sme_profiles.findFirst({
      where: { user_id: smeId, ...bookableSmeWhere },
      select: {
        headline: true,
        sme_services: {
          where: { service_id: serviceId },
          select: { sme_id: true },
        },
      },
    });
    if (!row)
      throw new BadRequestException(
        'This expert is not available for bookings right now. Please choose another.',
      );
    if (row.sme_services.length === 0)
      throw new BadRequestException(
        `This expert doesn't offer ${serviceName} consultations. Please choose another.`,
      );
  }

  // -------------------------------------------------------------------------
  // The SME themselves (no role check: having a profile is what makes them one,
  // and it works before their token is refreshed with the SME role)
  // -------------------------------------------------------------------------

  async getMine(userId: string) {
    const row = await this.prisma.sme_profiles.findFirst({
      where: { user_id: userId, deleted_at: null },
      select: fullSelect,
    });
    if (!row)
      throw new NotFoundException("You don't have an expert profile yet.");
    return toFull(row);
  }

  async updateMine(userId: string, dto: UpdateMySmeProfileDto) {
    if (dto.headline === null)
      throw new BadRequestException('Headline cannot be empty.');
    const exists = await this.prisma.sme_profiles.findFirst({
      where: { user_id: userId, deleted_at: null },
      select: { user_id: true },
    });
    if (!exists)
      throw new NotFoundException("You don't have an expert profile yet.");

    const row = await this.prisma.sme_profiles.update({
      where: { user_id: userId },
      data: {
        headline: dto.headline,
        bio: text(dto.bio),
        languages: list(dto.languages),
        is_accepting_consultations: dto.is_accepting_consultations,
      },
      select: fullSelect,
    });
    return toFull(row);
  }

  // -------------------------------------------------------------------------
  // Admin
  // -------------------------------------------------------------------------

  adminList(query: ListSmesDto) {
    const where: Prisma.sme_profilesWhereInput = {
      deleted_at: null,
      users: {
        deleted_at: null,
        ...(query.q && {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            { email: { contains: query.q, mode: 'insensitive' } },
          ],
        }),
      },
      ...(query.status && { verification_status: query.status }),
      ...(query.service_id && {
        sme_services: { some: { service_id: query.service_id } },
      }),
    };

    return paginate({
      page: query.page,
      limit: query.limit,
      findMany: async (skip, take) =>
        (
          await this.prisma.sme_profiles.findMany({
            where,
            select: fullSelect,
            orderBy: [{ users: { name: 'asc' } }, { user_id: 'asc' }],
            skip,
            take,
          })
        ).map(toFull),
      count: () => this.prisma.sme_profiles.count({ where }),
    });
  }

  async adminGet(id: string) {
    const row = await this.prisma.sme_profiles.findFirst({
      where: { user_id: id, deleted_at: null },
      select: fullSelect,
    });
    if (!row) throw new NotFoundException('Expert not found.');
    return toFull(row);
  }

  /** Grants the SME role to an existing account and creates a PENDING profile. */
  async adminCreate(dto: CreateSmeDto) {
    if (!dto.headline) throw new BadRequestException('Headline is required.');

    const user = await this.prisma.users.findFirst({
      where: { email: dto.email, deleted_at: null },
      select: { id: true, status: true },
    });
    if (!user)
      throw new NotFoundException(
        'No account uses that email. Ask the expert to sign up first, then try again.',
      );

    const existing = await this.prisma.sme_profiles.findUnique({
      where: { user_id: user.id },
      select: { deleted_at: true },
    });
    if (existing && !existing.deleted_at)
      throw new ConflictException(
        'This account already has an expert profile.',
      );

    const serviceIds = await this.checkServices(dto.service_ids);
    const fields = this.adminFields(dto);

    await this.prisma.$transaction(async (tx) => {
      const role = await tx.roles.upsert({
        where: { name: 'SME' },
        update: {},
        create: { name: 'SME' },
        select: { id: true },
      });
      await tx.user_roles.upsert({
        where: { user_id_role_id: { user_id: user.id, role_id: role.id } },
        update: {},
        create: { user_id: user.id, role_id: role.id },
      });

      const base = {
        ...fields,
        headline: dto.headline!,
        verification_status: sme_verification_status.PENDING,
        verified_by: null,
        verified_at: null,
      };
      if (existing) {
        // Previously removed: bring it back as a fresh, unverified profile.
        await tx.sme_profiles.update({
          where: { user_id: user.id },
          data: {
            ...base,
            qualifications: base.qualifications ?? [],
            specializations: base.specializations ?? [],
            languages: base.languages ?? [],
            deleted_at: null,
          },
        });
        await tx.sme_services.deleteMany({ where: { sme_id: user.id } });
      } else {
        await tx.sme_profiles.create({ data: { ...base, user_id: user.id } });
      }
      if (serviceIds?.length) {
        await tx.sme_services.createMany({
          data: serviceIds.map((service_id) => ({
            sme_id: user.id,
            service_id,
          })),
          skipDuplicates: true,
        });
      }
    });

    return this.adminGet(user.id);
  }

  async adminUpdate(id: string, dto: UpdateSmeDto) {
    if (dto.headline === null)
      throw new BadRequestException('Headline cannot be empty.');
    await this.adminGet(id);
    const serviceIds = await this.checkServices(dto.service_ids);

    await this.prisma.$transaction(async (tx) => {
      await tx.sme_profiles.update({
        where: { user_id: id },
        data: this.adminFields(dto),
      });
      if (serviceIds) {
        await tx.sme_services.deleteMany({
          where: { sme_id: id, service_id: { notIn: serviceIds } },
        });
        if (serviceIds.length) {
          await tx.sme_services.createMany({
            data: serviceIds.map((service_id) => ({ sme_id: id, service_id })),
            skipDuplicates: true,
          });
        }
      }
    });
    return this.adminGet(id);
  }

  /** PENDING/SUSPENDED → VERIFIED: shown at checkout and bookable. */
  async verify(id: string, adminId: string) {
    const sme = await this.adminGet(id);
    if (sme.services.length === 0)
      throw new BadRequestException(
        'Add at least one consultation service before verifying this expert.',
      );
    await this.prisma.sme_profiles.update({
      where: { user_id: id },
      data: {
        verification_status: sme_verification_status.VERIFIED,
        verified_by: adminId,
        verified_at: new Date(),
      },
    });
    return this.adminGet(id);
  }

  /** Hidden from checkout; existing consultations carry on. */
  async suspend(id: string) {
    await this.adminGet(id);
    await this.prisma.sme_profiles.update({
      where: { user_id: id },
      data: { verification_status: sme_verification_status.SUSPENDED },
    });
    return this.adminGet(id);
  }

  // -------------------------------------------------------------------------

  private adminFields(dto: UpdateSmeDto) {
    return {
      headline: dto.headline ?? undefined,
      bio: text(dto.bio),
      years_of_experience: dto.years_of_experience,
      qualifications: list(dto.qualifications),
      specializations: list(dto.specializations),
      languages: list(dto.languages),
      city: text(dto.city),
      state: text(dto.state),
      registration_authority: text(dto.registration_authority),
      registration_number: text(dto.registration_number),
      is_accepting_consultations: dto.is_accepting_consultations,
    };
  }

  /** Dedupes and checks every service exists; undefined = "don't change". */
  private async checkServices(ids: string[] | undefined) {
    if (ids === undefined) return undefined;
    const unique = [...new Set(ids)];
    if (!unique.length) return unique;
    const found = await this.prisma.consultation_services.findMany({
      where: { id: { in: unique } },
      select: { id: true },
    });
    if (found.length !== unique.length)
      throw new BadRequestException(
        'One or more consultation services do not exist.',
      );
    return unique;
  }
}
