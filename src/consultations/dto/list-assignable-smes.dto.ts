import { IsOptional, IsUUID } from 'class-validator';
import { PaginationDto } from 'src/common/pagination/pagination.dto';

/** GET admin/consultations/smes?service_id — only experts who offer that service. */
export class ListAssignableSmesDto extends PaginationDto {
  @IsOptional()
  @IsUUID()
  service_id?: string;
}
