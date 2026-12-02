import { z } from 'zod';

// Main database format. null always means "brak danych" (the source does not say).
// Never replace null with a guess: 0 zł, "no", or a made-up hour are facts, not defaults.

const date = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM');
const url = z.url({ protocol: /^https?$/ });
const timestamp = z.iso.datetime({ offset: true });

export const EVENT_CATEGORIES = [
  'music',
  'theatre',
  'film',
  'exhibitions',
  'workshops',
  'talks',
  'literature',
  'festivals',
  'family',
  'tours',
  'education',
  'sport',
  'nightlife',
  'church',
  'community',
  'other',
] as const;

export const PLACE_CATEGORIES = [
  'culture',
  'education',
  'nightlife',
  'sport',
  'outdoors',
  'animals',
  'food',
  'cafes',
  'churches',
  'shops',
  'pharmacies',
] as const;

/** yes / no / partial (with a limit described in notes or rawText) / null = brak danych. */
const feature = z.enum(['yes', 'no', 'partial']).nullable();

export const accessibilityFields = {
  wheelchair: feature,
  stepFreeEntrance: feature,
  elevator: feature,
  accessibleToilet: feature,
  babyChanging: feature,
  inductionLoop: feature,
  signLanguage: feature,
  audioDescription: feature,
  quietSupport: feature,
  groundFloor: feature,
};

export const priceSchema = z
  .strictObject({
    type: z.enum(['free', 'paid', 'unknown']),
    min: z.number().nonnegative().nullable(),
    max: z.number().nonnegative().nullable(),
    currency: z.literal('PLN'),
    rawText: z.string().nullable(),
  })
  .refine((price) => price.type !== 'free' || (price.min === 0 && price.max === 0), {
    message: 'A free price must have min = 0 and max = 0',
  })
  .refine((price) => price.type !== 'unknown' || (price.min === null && price.max === null), {
    message: 'An unknown price must not have amounts',
  })
  .refine((price) => (price.min === null) === (price.max === null), {
    message: 'min and max must both be set or both be null',
  })
  .refine((price) => price.min === null || price.max === null || price.min <= price.max, {
    message: 'min must not be greater than max',
  });

export const sourceSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  url,
  kind: z.enum(['events', 'map']),
  terms: z.strictObject({
    // not_found = we found no reuse rules. It is NOT a permission.
    status: z.enum(['allowed', 'not_found', 'ask', 'forbidden']),
    url: url.nullable(),
    note: z.string(),
    checkedAt: date,
  }),
});

export const placeSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  /** Exact names used by event sources, used to link events to this place. */
  aliases: z.array(z.string().min(1)),
  category: z.enum(PLACE_CATEGORIES),
  tags: z.array(z.string()),
  address: z.string().nullable(),
  district: z.string().nullable(),
  coordinates: z.strictObject({ lat: z.number(), lon: z.number() }).nullable(),
  indoor: z.boolean().nullable(),
  openingHours: z
    .strictObject({
      /** Days: 1 = Monday … 7 = Sunday. */
      weekly: z.array(
        z.strictObject({
          days: z.array(z.number().int().min(1).max(7)).min(1),
          opens: time,
          closes: time,
        }),
      ),
      /** Hours on public holidays. null = brak danych. */
      holidays: z.string().nullable(),
      note: z.string().nullable(),
    })
    .nullable(),
  price: priceSchema.nullable(),
  /** A regular programme in words, e.g. a church's Mass times. Optional: most places have none. */
  regularSchedule: z.strictObject({ text: z.string().min(1) }).nullable().optional(),
  accessibility: z.strictObject({ ...accessibilityFields, notes: z.string().nullable() }),
  /** Where each group of facts comes from. */
  sources: z
    .array(
      z.strictObject({
        url,
        fields: z.array(z.string().min(1)).min(1),
        checkedAt: date,
      }),
    )
    .min(1),
});

export const sessionSchema = z
  .strictObject({ date, startTime: time.nullable(), endTime: time.nullable() })
  .refine((session) => session.endTime === null || session.startTime !== null, {
    message: 'An end time needs a start time',
  });

export const eventSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9-]+$/),
    title: z.string().min(1),
    category: z.enum(EVENT_CATEGORIES),
    /** Tags exactly as the source gives them. */
    tags: z.array(z.string()),
    when: z.strictObject({
      /** Exact dates. Only sessions with a start time can be planned at a given hour. */
      sessions: z.array(sessionSchema),
      /** A date range without a confirmed programme for each day, e.g. a festival or exhibition. */
      period: z.strictObject({ from: date, to: date }).nullable(),
      rawText: z.string().min(1),
    }),
    where: z.strictObject({
      /**
       * Places from data/places. Several IDs = the source does not say which place hosts which session.
       * Empty = a place we have not verified yet: only rawText is known, so there are no coordinates.
       */
      placeIds: z.array(z.string()),
      room: z.string().nullable(),
      rawText: z.string().min(1),
    }),
    price: priceSchema,
    registration: z.strictObject({ required: z.boolean(), rawText: z.string() }).nullable(),
    audience: z.string().nullable(),
    accessibility: z.strictObject({ ...accessibilityFields, rawText: z.string().nullable() }),
    status: z.enum(['scheduled', 'cancelled', 'unknown']),
    sources: z
      .array(z.strictObject({ sourceId: z.string(), url, fetchedAt: timestamp }))
      .min(1),
  })
  .refine((event) => event.when.sessions.length > 0 || event.when.period !== null, {
    message: 'An event needs at least one session or a period',
  })
  .refine((event) => !event.when.period || event.when.period.from <= event.when.period.to, {
    message: 'A period must not end before it starts',
  });

export const sourcesFileSchema = z.array(sourceSchema);
export const placesFileSchema = z.array(placeSchema);
export const eventsFileSchema = z.strictObject({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  updatedAt: timestamp,
  sources: z.array(
    z.strictObject({
      sourceId: z.string(),
      lastAttemptAt: timestamp,
      lastSuccessAt: timestamp.nullable(),
      error: z.string().nullable(),
    }),
  ),
  events: z.array(eventSchema),
});

export type EventCategory = (typeof EVENT_CATEGORIES)[number];
export type Accessibility = { [K in keyof typeof accessibilityFields]: z.infer<typeof feature> };
export type Price = z.infer<typeof priceSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type Place = z.infer<typeof placeSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type GdanskEvent = z.infer<typeof eventSchema>;
export type EventsFile = z.infer<typeof eventsFileSchema>;

export function emptyAccessibility(): Accessibility {
  return {
    wheelchair: null,
    stepFreeEntrance: null,
    elevator: null,
    accessibleToilet: null,
    babyChanging: null,
    inductionLoop: null,
    signLanguage: null,
    audioDescription: null,
    quietSupport: null,
    groundFloor: null,
  };
}
