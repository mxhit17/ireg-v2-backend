import { UpdateConsultationServiceDto } from './update-consultation-service.dto';

/**
 * POST admin/consultation-services. `name` and `price` are required (checked
 * in the service); slug defaults to one made from the name.
 */
export class CreateConsultationServiceDto extends UpdateConsultationServiceDto {}
