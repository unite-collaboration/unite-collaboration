import { Controller, Get, Query } from "@nestjs/common";
import { type SearchQuery, searchQuerySchema } from "@unite/contracts";
import { SearchService } from "./search.service.js";

@Controller("search")
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  matches(@Query({ schema: searchQuerySchema }) query: SearchQuery) {
    return this.search.search(query);
  }

  /** Separate, because the model takes a moment while matches are there at once. */
  @Get("related")
  related(@Query({ schema: searchQuerySchema }) query: SearchQuery) {
    return this.search.related(query);
  }
}
