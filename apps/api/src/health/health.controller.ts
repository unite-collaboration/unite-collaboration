import { Controller, Get } from "@nestjs/common";
import type { Health } from "@unite/contracts";

@Controller("health")
export class HealthController {
  @Get()
  check(): Health {
    return { status: "ok" };
  }
}
