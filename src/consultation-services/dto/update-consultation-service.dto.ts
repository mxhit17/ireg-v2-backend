import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** '' → null so the description can be cleared. */
const trimToNull = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const t = value.trim();
    return t === '' ? null : t;
  });

/** PATCH admin/consultation-services/:id — every field optional. */
export class UpdateConsultationServiceDto {
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name?: string;

  /** URL key, e.g. "chartered-accountant". Lowercase letters, digits and hyphens. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MaxLength(220)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message:
      'slug may only contain lowercase letters, digits and single hyphens',
  })
  slug?: string;

  @IsOptional()
  @trimToNull()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  /** Cashfree can't take payments under ₹1, so a service must cost at least 1. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(10_000_000)
  price?: number;

  /** Payments run through Cashfree in INR only. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(['INR'])
  currency?: string;

  /** How long the chat stays open once it starts. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  duration_days?: number;

  /** Inactive services are hidden from users and can't be booked. */
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
