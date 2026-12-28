import { Injectable } from "@nestjs/common";
import {
  type Actor,
  cutSnippet,
  inWords,
  placeOfWords,
  type RelatedResult,
  type SearchHit,
  type SearchQuery,
  type SearchResult,
} from "@unite/contracts";
import { type SQL, sql } from "drizzle-orm";
import type { Database } from "../database/database.js";
import { InjectDatabase } from "../database/database.module.js";
import { VECTOR_SIZE } from "../database/schema.js";
import { readUtterances } from "../documents/transcript.js";
import { currentBody } from "../sync/bodies.js";
import { isVisibleTo } from "../sync/visibility.js";
import { ModelService } from "./model.service.js";
import { PICTURE_PART } from "./search-index.service.js";

const MAX_WORDS = 8;
/** Shorter words resemble too many others to guess what was meant. */
const MIN_GUESS_LENGTH = 4;
/** Pictures get places of their own: texts always seem closer to a text than pictures do. */
const RELATED_TEXTS = 6;
const RELATED_PICTURES = 3;

interface Row extends Record<string, unknown> {
  id: string;
  type: SearchHit["type"];
  title: string;
  text: string;
  target_id: string | null;
}

/** The entity of each hit, with the title of what a comment is about, or of the meeting of a transcript. */
const DETAILS = sql`
  select best.id, entity.type, coalesce(nullif(best.title, ''), about.title, '') as title,
    best.text, coalesce(comment.target_id, file.target_id, transcript.meeting_id) as target_id
  from best
  join entity on entity.id = best.id and entity.deleted_at is null
  left join comment on comment.id = best.id
  left join file on file.id = best.id
  left join transcript on transcript.id = best.id
  left join passage about on about.part = 0
    and about.entity_id = coalesce(comment.target_id, transcript.meeting_id)`;

@Injectable()
export class SearchService {
  constructor(
    @InjectDatabase() private readonly db: Database,
    private readonly model: ModelService,
  ) {}

  /** Every word has to appear, in any form and also inside of longer words. */
  async search(reader: Actor, { text: input, type, limit }: SearchQuery): Promise<SearchResult> {
    // Postgres does not take the character 0.
    const text = input.replaceAll("\0", "").trim();
    if (!text) return { matches: [] };
    const words = await this.meaningfulWords(text);
    const exact = await this.findWords(reader, words, text, type, limit, (word) => {
      const inside = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
      return sql`(passage.words @@ (plainto_tsquery('german', ${word}) || plainto_tsquery('english', ${word}))
        or passage.title ilike ${inside} or passage.text ilike ${inside})`;
    });
    if (exact.length) return { matches: exact };
    // Only now, because words that merely look alike would get in the way of proper matches.
    const matches = await this.findWords(reader, words, text, type, limit, (word) =>
      word.length < MIN_GUESS_LENGTH
        ? sql`(passage.title ilike ${`%${word.replace(/[\\%_]/g, "\\$&")}%`})`
        : sql`(${word} <% passage.title or ${word} <% passage.text)`,
    );
    return { matches };
  }

  async related(reader: Actor, { text, type }: SearchQuery): Promise<RelatedResult> {
    const meaning = await this.model.ofQuery(text).catch((error: Error) => {
      console.error("Language model:", error.message);
      return undefined;
    });
    if (!meaning) return { available: false, related: [] };
    const query = sql`${JSON.stringify(meaning)}::halfvec(${sql.raw(String(VECTOR_SIZE))})`;
    const closest = (condition: SQL, limit: number) => sql`
      (select * from (
        select distinct on (passage.entity_id) passage.entity_id as id, passage.title, passage.text,
          passage.meaning <=> ${query} as distance
        from passage join entity on entity.id = passage.entity_id and entity.deleted_at is null
        where passage.meaning is not null and ${condition} and ${isVisibleTo(reader)}
          and ${type ? sql`entity.type = ${type}` : sql`true`}
        order by passage.entity_id, distance
      ) nearest order by distance limit ${limit})`;
    const { rows } = await this.db.execute<Row>(sql`
      with best as (
        ${closest(sql`passage.part <> ${PICTURE_PART} and length(passage.title || passage.text) > 3`, RELATED_TEXTS)}
        union all
        ${closest(sql`passage.part = ${PICTURE_PART}`, RELATED_PICTURES)}
      )
      ${DETAILS} order by best.distance`);
    // A comment says little that its subject does not, so one hit for both is enough.
    const seen = new Set<string>();
    const hits = rows.filter(({ id, type, target_id }) => {
      const subject = type === "comment" && target_id ? target_id : id;
      return !seen.has(subject) && seen.add(subject);
    });
    const names = await this.titlesOf(hits.filter(({ title }) => !title).map(({ id }) => id));
    return {
      available: true,
      related: hits.map((row) =>
        toHit({ ...row, title: row.title || (names.get(row.id) ?? "") }, []),
      ),
    };
  }

  /** Leaves out words such as "the", unless there is nothing else. */
  private async meaningfulWords(text: string) {
    const all = [...new Set(text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.,_%-]*/gu) ?? [])]
      .map((word) => word.replace(/[.,-]+$/, ""))
      .slice(0, MAX_WORDS);
    if (!all.length) return [text];
    const { rows } = await this.db.execute<{ word: string }>(sql`
      select word from unnest(${sql.param(all)}::text[]) with ordinality as list(word, position)
      where numnode(plainto_tsquery('german', word)) > 0
        and numnode(plainto_tsquery('english', word)) > 0
      order by position`);
    return rows.length ? rows.map(({ word }) => word) : all;
  }

  private async findWords(
    reader: Actor,
    words: string[],
    text: string,
    type: SearchQuery["type"],
    limit: number,
    matches: (word: string) => SQL,
  ): Promise<SearchHit[]> {
    const conditions = words.map(matches);
    const flags = conditions.map((match, index) => sql`${match} as ${sql.raw(`w${index}`)}`);
    const names = words.map((_, index) => sql.raw(`w${index}`));
    // A word may be in one passage and the next word in another one.
    const complete = names.map((name) => sql`bool_or(${name})`);
    const count = names.map((name) => sql`${name}::int`);
    const phrase = text.toLowerCase();
    const { rows } = await this.db.execute<Row>(sql`
      with found as (
        select passage.entity_id, passage.part, passage.title, passage.text,
          ${sql.join(flags, sql`, `)},
          (case when lower(passage.title) = ${phrase} then 4
            when position(${phrase} in lower(passage.title)) > 0 then 2 else 0 end)
          + (case when position(${phrase} in lower(passage.text)) > 0 then 1 else 0 end)
          + ${sql.join(
            words.map((word) => sql`(position(${word} in lower(passage.title)) > 0)::int`),
            sql` + `,
          )}
          + ts_rank(passage.words, plainto_tsquery('german', ${words.join(" ")})) as score
        from passage join entity on entity.id = passage.entity_id
        where (${sql.join(conditions, sql` or `)}) and ${isVisibleTo(reader)}
          and ${type ? sql`entity.type = ${type}` : sql`true`}
      ), best as (
        select entity_id as id, max(score) as score,
          (array_agg(title order by ${sql.join(count, sql` + `)} desc, score desc, part))[1] as title,
          (array_agg(text order by ${sql.join(count, sql` + `)} desc, score desc, part))[1] as text
        from found group by entity_id having ${sql.join(complete, sql` and `)}
      )
      ${DETAILS} order by best.score desc, entity.updated_at desc limit ${limit}`);
    return Promise.all(
      rows.map(async (row) => {
        const hit = toHit(row, words);
        return row.type === "transcript" ? { ...hit, at: await this.placeOf(row.id, words) } : hit;
      }),
    );
  }

  /** When in a recording it was said, to open it there. */
  private async placeOf(id: string, words: string[]) {
    const doc = await this.db.transaction((tx) => currentBody(tx, id));
    return placeOfWords(readUtterances(doc), words);
  }

  /** Pictures are kept without a title, because the model does not see one. */
  private async titlesOf(ids: string[]) {
    if (!ids.length) return new Map<string, string>();
    const { rows } = await this.db.execute<{ id: string; title: string }>(
      sql`select entity_id as id, title from passage where part = 0 and entity_id = any(${sql.param(ids)}::uuid[])`,
    );
    return new Map(rows.map(({ id, title }) => [id, title]));
  }
}

const toHit = (row: Row, words: string[]): SearchHit => ({
  id: row.id,
  type: row.type,
  title: row.title,
  snippet: cutSnippet(inWords(row.text), words),
  targetId: row.target_id,
});
