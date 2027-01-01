// The web's module dashboard tabs (web parity phase 55). A dashboard is headline tiles and cards of rows; the screen only paints what a loader says.

export type Target = string | { pathname: string; params?: Record<string, string> };
export type Tone = 'ok' | 'warn' | 'bad';

export interface Tile {
  label: string;
  value: string;
  note?: string;
  tone?: Tone;
  to?: Target;
}
export interface Row {
  name: string;
  shown: string;
  /** Size of the bar (a number or a decimal string). Rows without it are listed with no bar. */
  weight?: string | number;
  tone?: Tone;
  note?: string;
  to?: Target;
}
export interface CardModel {
  title: string;
  sub?: string;
  rows: Row[];
  /** What to say when there is no row. */
  empty?: string;
  /** The part could not be read; the rest of the dashboard still shows. */
  error?: unknown;
  to?: Target;
}
export interface Dash {
  tiles: Tile[];
  cards: CardModel[];
}
