export const workspace = 'customers' as const;

export {
  resolveCustomer,
  upsertCustomerForClient,
  type CustomerRow,
  type SqlClient,
  type UpsertCustomerForClientInput,
  type UpsertCustomerInput,
} from './repository.ts';

export {
  getCustomerById,
  getCustomersByIds,
  listCustomers,
  type CustomerDetail,
  type CustomerSummary,
} from './queries.ts';
