import { sql } from "drizzle-orm";
import type { Transaction } from "../database/database.js";

/** Any fixed number: it only has to differ from other advisory locks in this database. */
const WRITE_LOCK = 7_302;

/**
 * One writer at a time, until commit. This makes the order of `seq` the order of commits: otherwise a
 * client could pull past a number whose transaction is still open and miss it.
 */
export const lockFeed = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock(${WRITE_LOCK})`);

export const nextSeq = sql`nextval('feed')`;
