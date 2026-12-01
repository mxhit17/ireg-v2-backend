import { IsIn, IsOptional } from 'class-validator';

/** GET admin/consultation-services?status=active|inactive|all (default all). */
export class ListConsultationServicesDto {
  @IsOptional()
  @IsIn(['active', 'inactive', 'all'])
  status: 'active' | 'inactive' | 'all' = 'all';
}
