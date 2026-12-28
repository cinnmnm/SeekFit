import type { Day } from './dates.ts';

export type Status = 'available' | 'wash' | 'borrowed' | 'broken' | 'unavailable';

export type Clothing = {
  id: string;
  name: string;
  category: string;
  size: string;
  brand: string;
  price: number | null;
  purchaseDate: Day | null;
  notes: string;
  status: Status;
  photoId: string | null;
  createdAt: number;
  /** Place in the user's own order; null for items added since it was last changed. */
  position: number | null;
  colors: string[];
  materials: string[];
  care: string[];
  tags: string[];
  /** Different days on which it was worn, up to today. */
  worn: number;
  lastWorn: Day | null;
};

/** A piece on the outfit canvas: its middle and width as parts of the canvas (0–1), and how far it is turned in degrees. */
export type Piece = { id: string; x: number; y: number; w: number; r: number };

export type Outfit = {
  id: string;
  name: string;
  notes: string;
  photoId: string | null;
  createdAt: number;
  /** Place in the user's own order; null for items added since it was last changed. */
  position: number | null;
  clothingIds: string[];
  /** How the clothes are arranged on the outfit canvas, from back to front. */
  layout: Piece[] | null;
  styles: string[];
  occasions: string[];
  temperatures: string[];
  weathers: string[];
  tags: string[];
  worn: number;
  lastWorn: Day | null;
};

export type Entry = { id: string; date: Day; outfitId: string; note: string };

export type DayWeather = {
  date: Day;
  code: number;
  tMin: number;
  tMax: number;
  rain: number;
  wind: number;
};

export type ClothingInput = Omit<Clothing, 'id' | 'createdAt' | 'position' | 'worn' | 'lastWorn'>;
export type OutfitInput = Omit<Outfit, 'id' | 'createdAt' | 'position' | 'worn' | 'lastWorn'>;
