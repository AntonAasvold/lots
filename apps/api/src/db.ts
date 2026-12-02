import pg from 'pg';

export type Ping = () => Promise<void>;

export function pingFromDatabaseUrl(databaseUrl: string): Ping {
  return async () => {
    const client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await client.query('select 1');
    } finally {
      await client.end();
    }
  };
}
