import type { FastifyBaseLogger } from 'fastify';
import type { LessonDetail, PackList } from '@thw/contracts';
import type { Database } from '../../platform/database.ts';
import { LruCache } from './lru.ts';
import { readCatalog, readLesson, readVersion } from './repository.ts';
import type { CatalogVersion } from './repository.ts';
import type { CatalogEntry } from './search.ts';

const TTL_MS = 30_000;
const MAX_LESSONS_IN_MEMORY = 500;

interface Snapshot {
  version: CatalogVersion;
  packs: PackList['items'];
  lessons: readonly CatalogEntry[];
  indexBySlug: ReadonlyMap<string, number>;
  /** Belongs to one snapshot, so a new catalog never mixes with old texts. */
  details: LruCache<string, Promise<LessonDetail | null>>;
}

/**
 * The published content, in memory. Every 30 seconds one request checks whether
 * a newer catalog was imported; requests that arrive meanwhile share the check.
 */
export class Catalog {
  readonly #db: Database;
  readonly #log: FastifyBaseLogger;
  readonly #ttlMs: number;
  readonly #onLoad: (version: CatalogVersion) => void;
  #snapshot: Snapshot | null = null;
  #checkedAt = 0;
  #refreshing: Promise<void> | null = null;

  constructor(options: {
    db: Database;
    log: FastifyBaseLogger;
    onLoad: (version: CatalogVersion) => void;
    ttlMs?: number | undefined;
  }) {
    this.#db = options.db;
    this.#log = options.log;
    this.#onLoad = options.onLoad;
    this.#ttlMs = options.ttlMs ?? TTL_MS;
  }

  async snapshot(): Promise<Snapshot> {
    if (!this.#snapshot || Date.now() - this.#checkedAt >= this.#ttlMs) await this.#refresh();
    if (!this.#snapshot) throw new Error('The catalog could not be loaded');
    return this.#snapshot;
  }

  /** The lesson and the catalog it came from, or null when there is none. */
  async lesson(slug: string): Promise<{ detail: LessonDetail; version: CatalogVersion } | null> {
    // A second round is only needed when an import finished since the snapshot.
    for (let round = 0; round < 2; round += 1) {
      const snapshot = await this.snapshot();
      const index = snapshot.indexBySlug.get(slug);
      if (index === undefined) return null;
      const detail = await this.#detail(snapshot, index);
      if (detail) return { detail, version: snapshot.version };
      await this.#refresh();
    }
    throw new Error('The catalog kept changing while a lesson was read');
  }

  #refresh(): Promise<void> {
    this.#refreshing ??= this.#reload().finally(() => {
      this.#refreshing = null;
    });
    return this.#refreshing;
  }

  async #reload(): Promise<void> {
    try {
      const { revision } = await readVersion(this.#db);
      if (revision === this.#snapshot?.version.revision) return;

      const content = await readCatalog(this.#db);
      if (content.skipped.length > 0) {
        this.#log.warn({ lessons: content.skipped }, 'lessons this version cannot read');
      }
      this.#snapshot = {
        version: content.version,
        packs: content.packs,
        lessons: content.lessons,
        indexBySlug: new Map(content.lessons.map((entry, index) => [entry.summary.slug, index])),
        details: new LruCache(MAX_LESSONS_IN_MEMORY),
      };
      this.#onLoad(content.version);
    } catch (error) {
      if (!this.#snapshot) throw error;
      this.#log.warn({ err: error }, 'catalog refresh failed, serving the previous one');
    } finally {
      // Also after a failure: during an outage, one request in 30 seconds
      // waits for the database instead of all of them.
      this.#checkedAt = Date.now();
    }
  }

  #detail(snapshot: Snapshot, index: number): Promise<LessonDetail | null> {
    const entry = snapshot.lessons[index];
    if (!entry) return Promise.resolve(null);
    const { slug } = entry.summary;
    const known = snapshot.details.get(slug);
    if (known) return known;

    const loading = this.#loadDetail(snapshot, entry, index);
    snapshot.details.set(slug, loading);
    const forget = () => snapshot.details.delete(slug);
    loading.then((detail) => {
      if (!detail) forget();
    }, forget);
    return loading;
  }

  async #loadDetail(
    snapshot: Snapshot,
    entry: CatalogEntry,
    index: number,
  ): Promise<LessonDetail | null> {
    const lesson = await readLesson(this.#db, entry);
    const pack = snapshot.packs.find(({ id }) => id === entry.summary.packId);
    if (!lesson || !pack) return null;

    const neighbour = (offset: -1 | 1) => {
      const other = snapshot.lessons[index + offset]?.summary;
      return other?.packId === pack.id ? { slug: other.slug, title: other.title } : null;
    };
    return {
      revision: entry.revision,
      exerciseRevisions: entry.exerciseRevisions,
      packId: pack.id,
      license: pack.license,
      attribution: pack.attribution,
      lesson,
      previous: neighbour(-1),
      next: neighbour(1),
    };
  }
}
