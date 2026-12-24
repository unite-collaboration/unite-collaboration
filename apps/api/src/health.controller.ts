import { Controller, Get } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { Public } from "./actors/auth.guard.js";
import type { Database } from "./database/database.js";
import { InjectDatabase } from "./database/database.module.js";
import { publicUrl } from "./public-url.js";

@Public()
@Controller("health")
export class HealthController {
  constructor(@InjectDatabase() private readonly db: Database) {}

  @Get()
  async check() {
    await this.db.execute(sql`select 1`);
    // What the apps for iOS and macOS look for before they add a server.
    return { status: "ok", name: "unite", apps: 1, address: publicUrl().origin };
  }
}
