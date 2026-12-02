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
    help: 'Dokumentation',
    customers: 'Kunder',
    admin: 'Admin',
  },

  help: {
    title: 'Dokumentation',
    apiHint: 'API-referens (Scalar) och OpenAPI-kontrakt öppnas i ny flik via API:t.',
    openApiDocs: 'Öppna API-dokumentation',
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

  admin: {
    apiClients: {
      title: 'API-klienter',
      intro: 'Skapa integrationsklienter. API-nyckeln visas bara en gång efter skapande.',
      create: 'Skapa klient',
      creating: 'Skapar…',
      list: 'Befintliga klienter',
      empty: 'Inga API-klienter ännu.',
      name: 'Namn',
      scopes: 'Scopes',
      defaultGroup: 'Standardgrupp',
      noGroup: 'Ingen',
      prefix: 'Prefix',
      active: 'Aktiv',
      yes: 'Ja',
      no: 'Nej',
      keyOnce: 'Spara nyckeln nu – den visas inte igen:',
      validation: 'Ange namn och minst ett scope.',
    },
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

  ticket: {
    loading: 'Hämtar ärende…',
    notFound: 'Ärendet hittades inte.',
    back: 'Tillbaka',
    public: 'Publikt',
    internal: 'Internt',
    replyMode: 'Svarsläge',
    publicPlaceholder: 'Skriv ett publikt svar…',
    internalPlaceholder: 'Skriv en intern anteckning…',
    send: 'Skicka',
    sendHint: 'Ctrl+Enter skickar',
    noMessages: 'Inga meddelanden ännu.',
    attachments: 'Bilagor',
    noAttachments: 'Inga bilagor.',
    timeline: 'Tidslinje',
    noEvents: 'Inga händelser ännu.',
    details: 'Detaljer',
    customer: 'Kund',
    assignee: 'Tilldelad',
    unassigned: 'Otilldelad',
    group: 'Grupp',
    source: 'Källa',
    tags: 'Taggar',
    keyboardHint: 'r svara · i intern · a tilldela mig · s nästa status',
  },

  newTicket: {
    title: 'Nytt ärende',
    subject: 'Ämne',
    description: 'Beskrivning',
    noGroup: 'Ingen grupp',
    create: 'Skapa ärende',
    saving: 'Skapar…',
    cancel: 'Avbryt',
  },

  customer: {
    searchLabel: 'Kund',
    searchPlaceholder: 'Sök namn, e-post eller referens…',
    searching: 'Söker…',
    createToggle: 'Ny kund',
    useNew: 'Använd ny kund',
    newCustomer: 'Ny kund',
    change: 'Byt kund',
    name: 'Namn',
    email: 'E-post',
    phone: 'Telefon',
    loading: 'Hämtar kund…',
    notFound: 'Kunden hittades inte.',
    externalRef: 'Extern referens',
    tickets: 'Ärenden',
    noTickets: 'Inga synliga ärenden för kunden.',
    updated: 'Uppdaterad',
  },
} as const;

export type SvMessages = typeof sv;
