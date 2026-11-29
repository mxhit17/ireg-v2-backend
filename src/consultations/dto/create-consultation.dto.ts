import { IsOptional, IsUUID } from 'class-validator';

export class CreateConsultationDto {
  @IsUUID()
  service_id!: string;

  /**
   * The expert the user picked at checkout (GET consultation-services/:id/smes).
   * Must be verified, taking bookings and offer this service. When given, the
   * consultation is ASSIGNED as soon as payment is confirmed.
   */
  @IsOptional()
  @IsUUID()
  sme_id?: string;
}
