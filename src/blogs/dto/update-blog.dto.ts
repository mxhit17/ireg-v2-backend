// import { IsOptional, IsString, IsUrl, MaxLength, MinLength, ValidateIf } from 'class-validator';

// export class UpdateBlogDto {
//   @ValidateIf((_object, value) => value !== undefined)
//   @IsString()
//   @MinLength(1)
//   @MaxLength(300)
//   title?: string;

//   @ValidateIf((_object, value) => value !== undefined)
//   @IsString()
//   @MaxLength(330)
//   slug?: string;

//   @IsOptional()
//   @IsString()
//   excerpt?: string | null;

//   @ValidateIf((_object, value) => value !== undefined)
//   @IsString()
//   @MinLength(1)
//   body?: string;

//   @IsOptional()
//   @IsUrl({ require_protocol: true })
//   cover_image_url?: string | null;

//   @IsOptional()
//   @IsString()
//   @MaxLength(200)
//   source_name?: string | null;

//   @IsOptional()
//   @IsUrl({ require_protocol: true })
//   source_url?: string | null;
// }

// dto/update-blog.dto.ts

import { blog_kind } from '../../generated/prisma/enums';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class UpdateBlogDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  excerpt?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  body?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  source_name?: string | null;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  source_url?: string | null;

  /** BLOG (IREG's own, default) or ARTICLE (from an online source — needs source_url). */
  @IsOptional()
  @IsEnum(blog_kind)
  kind?: blog_kind;
}
