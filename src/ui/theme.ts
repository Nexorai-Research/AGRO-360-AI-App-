// Light billing-app palette: pale blue ground, white cards, blue for controls, red for the main action.
export const colors = {
  brand: '#2a6496',
  brand2: '#0e8f7a',
  brandInk: '#ffffff',
  brandSoft: 'rgba(42, 100, 150, 0.10)',
  ink: '#263445',
  muted: '#5f6b7a',
  danger: '#b4232a',
  warn: '#8a5500',
  ok: '#176b3a',
  info: '#1f5fa6',
  bg: '#f3f6f9',
  card: '#ffffff',
  line: 'rgba(11, 31, 42, 0.10)',
  /** The clear border of cards, chips and boxes. */
  edge: '#b7c7d8',
  deep: '#3d4155',
  sapphire: '#1565a8',
  plum: '#5b3a8c',
  gold: '#d4a84b',
  cta: '#c23a50',
  ctaSoft: '#f8e6e9',
};
export const radius = 14;

/** A touch stronger than `line`, for the edge of inputs so they read as fields. */
export const lineStrong = 'rgba(11, 31, 42, 0.22)';

// Soft, tinted shadows (deep teal, never pure black) so cards lift a little off the page.
export const shadow = {
  card: {
    shadowColor: '#073b4c',
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  raised: {
    shadowColor: '#073b4c',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
} as const;

/** The shared look of a content card. Padding and gap stay with each screen. */
export const surface = {
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.edge,
  },
} as const;

/** Chips are pills. */
export const pill = 999;

/** What a pressed control looks like: a little lighter, no layout shift. */
export const pressedOpacity = 0.82;
