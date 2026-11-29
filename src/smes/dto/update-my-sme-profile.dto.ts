import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CleanList, TrimToNull } from './sme-fields';

/**
 * PATCH sme/profile — what an SME may change about themselves.
 * Credentials, services and verification stay admin-only.
 */
export class UpdateMySmeProfileDto {
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  headline?: string;

  /** null or '' clears the bio. */
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(3000)
  bio?: string | null;

  @IsOptional()
  @CleanList()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  languages?: string[];

  /** Pause new bookings without being hidden. */
  @IsOptional()
  @IsBoolean()
  is_accepting_consultations?: boolean;
}
