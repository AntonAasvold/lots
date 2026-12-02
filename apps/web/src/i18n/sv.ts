/** Swedish UI copy for the agent app (F3-01+). */
export const sv = {
  appName: 'Lots',
  tagline: 'Ärendehantering',

  nav: {
    queues: 'Köer',
    mineOpen: 'Mina öppna',
    unassigned: 'Otilldelade',
    pendingCustomer: 'Väntar på kund',
    allGroups: 'Alla i mina grupper',
    recentlyResolved: 'Nyligen lösta',
    newTicket: 'Nytt ärende',
    customers: 'Kunder',
    admin: 'Admin',
  },

  topbar: {
    searchPlaceholder: 'Sök ärenden…',
    notifications: 'Notiser',
    signOut: 'Logga ut',
    signedInAs: 'Inloggad som',
  },

  login: {
    title: 'Logga in i Lots',
    body: 'Du loggas in via organisationens identitetstjänst.',
    button: 'Logga in',
    loading: 'Dirigerar om…',
  },

  shell: {
    loading: 'Laddar…',
    unauthorized: 'Du är inte inloggad.',
    placeholderQueue: 'Kölistan kommer i nästa steg.',
    placeholderTicket: 'Ärendevyn kommer i nästa steg.',
    placeholderCustomer: 'Kundvyn kommer i nästa steg.',
    placeholderAdmin: 'Admin kommer i en senare fas.',
    placeholderNew: 'Formulär för nytt ärende kommer snart.',
  },

  list: {
    loading: 'Hämtar ärenden…',
    empty: 'Inga ärenden i den här kön.',
    status: 'Status',
    priority: 'Prioritet',
    any: 'Alla',
    clearFilters: 'Rensa filter',
    keyboardHint: 'j/k flytta · Enter öppna · / sök',
  },

  status: {
    new: 'Ny',
    open: 'Öppen',
    pending_customer: 'Väntar kund',
    pending_internal: 'Väntar internt',
    resolved: 'Löst',
    closed: 'Stängd',
  },

  priority: {
    low: 'Låg',
    normal: 'Normal',
    high: 'Hög',
    urgent: 'Brådskande',
  },
} as const;

export type SvMessages = typeof sv;
