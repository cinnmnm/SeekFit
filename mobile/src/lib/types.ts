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
  colors: string[];
  materials: string[];
  care: string[];
  tags: string[];
  /** Different days on which it was worn, up to today. */
  worn: number;
  lastWorn: Day | null;
};

export type Outfit = {
  id: string;
  name: string;
  notes: string;
  photoId: string | null;
  createdAt: number;
  clothingIds: string[];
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

export type ClothingInput = Omit<Clothing, 'id' | 'createdAt' | 'worn' | 'lastWorn'>;
export type OutfitInput = Omit<Outfit, 'id' | 'createdAt' | 'worn' | 'lastWorn'>;
