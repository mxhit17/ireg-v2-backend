import { IsEnum, IsOptional } from 'class-validator';
import { blog_kind } from '../../generated/prisma/enums';

/** GET blogs?kind=BLOG|ARTICLE — leave out for both. */
export class ListBlogsDto {
  @IsOptional()
  @IsEnum(blog_kind)
  kind?: blog_kind;
}
