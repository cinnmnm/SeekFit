import type { Status } from './types.ts';

export const CATEGORIES = ['Tops', 'Knitwear', 'Trousers', 'Shorts', 'Skirts', 'Dresses', 'Jackets', 'Coats', 'Suits', 'Sportswear', 'Footwear', 'Bags', 'Accessories'];

export const COLORS: Record<string, string> = {
  Black: '#1b1b1d', White: '#ffffff', Grey: '#9a9a9a', Beige: '#dcc9a8', Brown: '#6f4a2f', Red: '#c22f33', Orange: '#e07b2c',
  Yellow: '#eac53f', Green: '#3f7a4d', Blue: '#2f5f9e', Purple: '#6d4a93', Pink: '#e29ab2',
};

export const MATERIALS = ['Cotton', 'Polyester', 'Wool', 'Silk', 'Linen', 'Leather', 'Denim', 'Viscose', 'Cashmere'];
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const STATUSES: { value: Status; label: string }[] = [
  { value: 'available', label: 'Available' },
  { value: 'wash', label: 'In wash' },
  { value: 'borrowed', label: 'Borrowed' },
  { value: 'broken', label: 'Broken' },
  { value: 'unavailable', label: 'Unavailable' },
];
export const statusLabel = (s: Status) => STATUSES.find((x) => x.value === s)!.label;

export const STYLES = ['Casual', 'Smart casual', 'Formal', 'Sporty'];
export const OCCASIONS = ['Work', 'Date', 'Party', 'Wedding', 'Birthday', 'Travel', 'Home'];
export const WEATHERS = ['Sunny', 'Cloudy', 'Rain', 'Snow', 'Wind'];

/** min is included, max is not. */
export const TEMPERATURES = [
  { label: 'Freezing', hint: 'below 0°', min: -Infinity, max: 0 },
  { label: 'Cold', hint: '0–10°', min: 0, max: 10 },
  { label: 'Cool', hint: '10–15°', min: 10, max: 15 },
  { label: 'Mild', hint: '15–20°', min: 15, max: 20 },
  { label: 'Warm', hint: '20–25°', min: 20, max: 25 },
  { label: 'Hot', hint: '25–30°', min: 25, max: 30 },
  { label: 'Very hot', hint: 'over 30°', min: 30, max: Infinity },
];
