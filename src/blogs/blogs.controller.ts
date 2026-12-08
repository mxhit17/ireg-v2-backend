import { Controller, Get, Param, Query } from '@nestjs/common';
import { BlogsService } from './blogs.service';
import { ListBlogsDto } from './dto/list-blogs.dto';

@Controller('blogs')
export class BlogsController {
  constructor(private readonly blogsService: BlogsService) {}

  /** Published blogs and articles, newest first; ?kind=BLOG or ?kind=ARTICLE for one type. */
  @Get()
  listPublishedBlogs(@Query() query: ListBlogsDto) {
    return this.blogsService.listPublishedBlogs(query.kind);
  }

  @Get(':slug')
  getPublishedBlog(@Param('slug') slug: string) {
    return this.blogsService.getPublishedBlog(slug);
  }
}
