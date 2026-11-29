import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CleanList, TrimToNull } from './sme-fields';

/** PATCH admin/smes/:id — every profile field, plus the services the SME offers. */
export class UpdateSmeDto {
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  headline?: string;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(3000)
  bio?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(70)
  years_of_experience?: number | null;

  @IsOptional()
  @CleanList()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  qualifications?: string[];

  @IsOptional()
  @CleanList()
  @IsArray()
  @ArrayMaxSize(15)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  specializations?: string[];

  @IsOptional()
  @CleanList()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  languages?: string[];

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(150)
  city?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(150)
  state?: string | null;

  /** Admin-only, never shown to users. e.g. "ICAI", "Bar Council of Delhi". */
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(150)
  registration_authority?: string | null;

  /** Admin-only, never shown to users. */
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(100)
  registration_number?: string | null;

  @IsOptional()
  @IsBoolean()
  is_accepting_consultations?: boolean;

  /** Replaces the full set of consultation services this SME can take. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  service_ids?: string[];
}
