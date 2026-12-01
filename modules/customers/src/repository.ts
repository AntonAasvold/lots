import { createId } from '@lots/common';

export type SqlClient = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: Array<Record<string, unknown>> }>;
};

export type UpsertCustomerInput = {
  id?: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  external_ref?: string | null;
  api_client_id?: string | null;
};

export type CustomerRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  external_ref: string;
};

/** Find existing customer by id, or create one for agent UI (TCK-04). */
export async function resolveCustomer(
  client: SqlClient,
  input: UpsertCustomerInput,
): Promise<CustomerRow> {
  if (input.id) {
    const existing = await client.query(
      `select id, name, email, phone, external_ref from customers.customers where id = $1`,
      [input.id],
    );
    const row = existing.rows[0];
    if (!row) {
      const err = new Error(`customer not found: ${input.id}`);
      (err as Error & { code: string }).code = 'customer_not_found';
      throw err;
    }
    if (input.name || input.email !== undefined || input.phone !== undefined) {
      await client.query(
        `update customers.customers
            set name = coalesce($2, name),
                email = coalesce($3, email),
                phone = coalesce($4, phone),
                updated_at = now()
          where id = $1`,
        [input.id, input.name || null, input.email ?? null, input.phone ?? null],
      );
    }
    return {
      id: String(row.id),
      name: input.name || String(row.name),
      email: input.email !== undefined ? (input.email ?? null) : row.email == null ? null : String(row.email),
      phone: input.phone !== undefined ? (input.phone ?? null) : row.phone == null ? null : String(row.phone),
      external_ref: String(row.external_ref),
    };
  }

  const id = createId('cus');
  const externalRef = input.external_ref?.trim() || `ui:${id}`;
  const inserted = await client.query(
    `insert into customers.customers
       (id, api_client_id, external_ref, name, email, phone)
     values ($1, $2, $3, $4, $5, $6)
     returning id, name, email, phone, external_ref`,
    [
      id,
      input.api_client_id ?? null,
      externalRef,
      input.name,
      input.email ?? null,
      input.phone ?? null,
    ],
  );
  const row = inserted.rows[0];
  if (!row) throw new Error('customer insert returned no row');
  return {
    id: String(row.id),
    name: String(row.name),
    email: row.email == null ? null : String(row.email),
    phone: row.phone == null ? null : String(row.phone),
    external_ref: String(row.external_ref),
  };
}
