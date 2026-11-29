import { IsEmail, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { UpdateSmeDto } from './update-sme.dto';

/**
 * POST admin/smes — turn an existing account (by email) into an SME:
 * grants the SME role and creates a PENDING profile. `headline` is required
 * here (checked in the service; the inherited field is optional for PATCH).
 */
export class CreateSmeDto extends UpdateSmeDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(320)
  email!: string;
}
