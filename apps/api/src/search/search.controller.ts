import { Controller, Get, Query } from "@nestjs/common";
import { type Actor, type SearchQuery, searchQuerySchema } from "@unite/contracts";
import { CurrentActor } from "../actors/auth.guard.js";
import { SearchService } from "./search.service.js";

@Controller("search")
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  matches(@CurrentActor() actor: Actor, @Query({ schema: searchQuerySchema }) query: SearchQuery) {
    return this.search.search(actor, query);
  }

  /** Separate, because the model takes a moment while matches are there at once. */
  @Get("related")
  related(@CurrentActor() actor: Actor, @Query({ schema: searchQuerySchema }) query: SearchQuery) {
    return this.search.related(actor, query);
  }
}
