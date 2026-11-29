import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationDto } from 'src/common/pagination/pagination.dto';
import { sme_verification_status } from 'src/generated/prisma/enums';

/** GET admin/smes?status&service_id&q&page&limit */
export class ListSmesDto extends PaginationDto {
  @IsOptional()
  @IsEnum(sme_verification_status)
  status?: sme_verification_status;

  @IsOptional()
  @IsUUID()
  service_id?: string;

  /** Name or email contains. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  q?: string;
}
