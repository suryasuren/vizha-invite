const PAGE_SIZE = 1000;
const ETAG = "md5(value || ':' || extract(epoch FROM updated_at)::text)";
const storeName = /^[a-z0-9-]{1,80}$/;

async function runtimePool() {
  const { backend } = await import("../runtime");
  return backend().pool;
}

/** @param {string | {name: string, [key: string]: unknown}} options */
export function getStore(options) {
  return postgresStore(typeof options === "string" ? options : options.name);
}

/**
 * @param {string} name
 * @param {() => Promise<{query: (sql: string, values: unknown[]) => Promise<{rowCount: number | null, rows: any[]}>}>} [resolvePool]
 */
export function postgresStore(name, resolvePool = runtimePool) {
  if (!storeName.test(name)) throw Error("Invalid object store name.");
  const query = async (sql, values) => (await resolvePool()).query(sql, values);
  const checkKey = (key) => {
    if (typeof key !== "string" || key.length < 1 || key.length > 600)
      throw Error("Invalid object key.");
    return key;
  };
  const checkPrefix = (prefix = "") => {
    if (typeof prefix !== "string" || prefix.length > 600)
      throw Error("Invalid object prefix.");
    return prefix;
  };

  async function blobsPage(prefix, after) {
    const { rows } = await query(
      `SELECT key FROM object_store
        WHERE store=$1 AND starts_with(key,$2) AND key > $3
        ORDER BY key LIMIT ${PAGE_SIZE}`,
      [name, prefix, after],
    );
    return rows.map((row) => ({ key: row.key, etag: "" }));
  }

  async function directoryPage(prefix) {
    const { rows } = await query(
      `SELECT DISTINCT
          CASE WHEN strpos(substr(key, length($2)+1), '/') > 0
            THEN $2 || split_part(substr(key, length($2)+1), '/', 1) || '/'
          END AS directory,
          CASE WHEN strpos(substr(key, length($2)+1), '/') = 0 THEN key END AS key
        FROM object_store
        WHERE store=$1 AND starts_with(key,$2)`,
      [name, prefix],
    );
    return {
      blobs: rows
        .filter((row) => row.key)
        .map((row) => ({ key: row.key, etag: "" }))
        .sort((a, b) => (a.key < b.key ? -1 : 1)),
      directories: rows
        .filter((row) => row.directory)
        .map((row) => row.directory)
        .sort(),
    };
  }

  async function* pages({ prefix, directories }) {
    if (directories) {
      yield await directoryPage(prefix);
      return;
    }
    let after = "";
    while (true) {
      const blobs = await blobsPage(prefix, after);
      if (!blobs.length) return;
      yield { blobs, directories: [] };
      if (blobs.length < PAGE_SIZE) return;
      after = blobs[blobs.length - 1].key;
    }
  }

  const store = {
    /** @param {string} key @param {{type?: "text" | "json"}} [options] */
    async get(key, options = {}) {
      const { rows } = await query(
        "SELECT value FROM object_store WHERE store=$1 AND key=$2",
        [name, checkKey(key)],
      );
      if (!rows.length) return null;
      return options.type === "json"
        ? JSON.parse(rows[0].value)
        : rows[0].value;
    },
    /** @param {string} key @param {{type?: "text" | "json"}} [options] */
    async getWithMetadata(key, options = {}) {
      const { rows } = await query(
        `SELECT value, ${ETAG} AS etag FROM object_store WHERE store=$1 AND key=$2`,
        [name, checkKey(key)],
      );
      if (!rows.length) return null;
      return {
        data:
          options.type === "json" ? JSON.parse(rows[0].value) : rows[0].value,
        etag: rows[0].etag,
        metadata: {},
      };
    },
    /** @param {string} key @param {string} value @param {{onlyIfNew?: boolean, onlyIfMatch?: string}} [options] */
    async set(key, value, options = {}) {
      if (typeof value !== "string")
        throw TypeError("Object values must be strings.");
      if (options.onlyIfNew && options.onlyIfMatch !== undefined)
        throw TypeError("Choose onlyIfNew or onlyIfMatch, not both.");
      if (
        options.onlyIfMatch !== undefined &&
        !/^[0-9a-f]{32}$/.test(options.onlyIfMatch)
      )
        throw TypeError("Invalid object etag.");
      const values = [name, checkKey(key), value];
      const sql =
        options.onlyIfMatch !== undefined
          ? `UPDATE object_store SET value=$3, updated_at=clock_timestamp()
              WHERE store=$1 AND key=$2 AND ${ETAG}=$4 RETURNING ${ETAG} AS etag`
          : options.onlyIfNew
            ? `INSERT INTO object_store(store,key,value) VALUES($1,$2,$3)
                ON CONFLICT (store,key) DO NOTHING RETURNING ${ETAG} AS etag`
            : `INSERT INTO object_store(store,key,value) VALUES($1,$2,$3)
                ON CONFLICT (store,key) DO UPDATE
                SET value=excluded.value, updated_at=clock_timestamp()
                RETURNING ${ETAG} AS etag`;
      if (options.onlyIfMatch !== undefined) values.push(options.onlyIfMatch);
      const result = await query(sql, values);
      return {
        modified: result.rowCount === 1,
        etag: result.rows[0]?.etag ?? "",
      };
    },
    /** @param {string} key @param {unknown} value @param {{onlyIfNew?: boolean, onlyIfMatch?: string}} [options] */
    setJSON(key, value, options) {
      return store.set(key, JSON.stringify(value), options);
    },
    /** @param {string} key */
    async delete(key) {
      await query("DELETE FROM object_store WHERE store=$1 AND key=$2", [
        name,
        checkKey(key),
      ]);
    },
    /** @param {{prefix?: string, directories?: boolean, paginate?: boolean}} [options] */
    list(options = {}) {
      const settings = {
        prefix: checkPrefix(options.prefix),
        directories: Boolean(options.directories),
      };
      if (options.paginate) return pages(settings);
      return (async () => {
        const result = { blobs: [], directories: [] };
        for await (const page of pages(settings)) {
          result.blobs.push(...page.blobs);
          result.directories.push(...page.directories);
        }
        return result;
      })();
    },
  };
  return store;
}
