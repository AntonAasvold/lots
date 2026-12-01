export const workspace = 'customers' as const;

export {
  resolveCustomer,
  type CustomerRow,
  type SqlClient,
  type UpsertCustomerInput,
} from './repository.ts';

export {
  getCustomerById,
  listCustomers,
  type CustomerDetail,
  type CustomerSummary,
} from './queries.ts';
