import { Controller, Get } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { Public } from "./actors/auth.guard.js";
import type { Database } from "./database/database.js";
import { InjectDatabase } from "./database/database.module.js";

@Public()
@Controller("health")
export class HealthController {
  constructor(@InjectDatabase() private readonly db: Database) {}

  @Get()
  async check() {
    await this.db.execute(sql`select 1`);
    return { status: "ok" };
  }
}
