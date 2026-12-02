/** Map ticket status/priority to Web Awesome badge variants (core only). */

export type WaBadgeVariant = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

export function statusBadgeVariant(status: string): WaBadgeVariant {
  switch (status) {
    case 'new':
      return 'brand';
    case 'open':
      return 'brand';
    case 'pending_customer':
    case 'pending_internal':
      return 'warning';
    case 'resolved':
      return 'success';
    case 'closed':
      return 'neutral';
    default:
      return 'neutral';
  }
}

export function priorityBadgeVariant(priority: string): WaBadgeVariant {
  switch (priority) {
    case 'urgent':
      return 'danger';
    case 'high':
      return 'warning';
    case 'normal':
      return 'neutral';
    case 'low':
      return 'neutral';
    default:
      return 'neutral';
  }
}
