/** Swedish UI copy for the agent app (F3-01). */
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
} as const;

export type SvMessages = typeof sv;
