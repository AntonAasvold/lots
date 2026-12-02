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

export type UpsertCustomerForClientInput = {
  api_client_id: string;
  external_ref: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
};

/**
 * AUT-01 / TCK-04: upsert a customer on (api_client_id, external_ref).
 * Omitted name/email/phone never overwrite existing values; a new customer
 * without a name falls back to its external_ref (name is NOT NULL).
 */
export async function upsertCustomerForClient(
  client: SqlClient,
  input: UpsertCustomerForClientInput,
): Promise<CustomerRow> {
  const externalRef = input.external_ref.trim();
  if (!externalRef) throw new Error('external_ref is required');
  const name = input.name?.trim() || null;

  const result = await client.query(
    `insert into customers.customers
       (id, api_client_id, external_ref, name, email, phone)
     values ($1, $2, $3, coalesce($4::text, $3), $5::text, $6::text)
     on conflict (api_client_id, external_ref) do update
       set name = coalesce($4::text, customers.customers.name),
           email = coalesce($5::text, customers.customers.email),
           phone = coalesce($6::text, customers.customers.phone),
           updated_at = now()
     returning id, name, email, phone, external_ref`,
    [
      createId('cus'),
      input.api_client_id,
      externalRef,
      name,
      input.email ?? null,
      input.phone ?? null,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error('customer upsert returned no row');
  return {
    id: String(row.id),
    name: String(row.name),
    email: row.email == null ? null : String(row.email),
    phone: row.phone == null ? null : String(row.phone),
    external_ref: String(row.external_ref),
  };
}
