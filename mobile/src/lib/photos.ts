import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { Repo } from '../data/repo.ts';
import { toPixels, type Rect } from './crop.ts';

/** Photos live in the app's permanent storage. Only ids are saved, because the full path can change after an update. */
const dir = (name: string) => {
  const d = new Directory(Paths.document, name);
  if (!d.exists) d.create({ intermediates: true });
  return d;
};

export type Size = 'full' | 'thumb';
export const photoUri = (id: string, size: Size = 'thumb') => new File(Paths.document, size === 'full' ? 'photos' : 'thumbs', `${id}.webp`).uri;

const store = async (source: string, max: number, quality: number, target: File) => {
  const loaded = await ImageManipulator.manipulate(source).renderAsync();
  const scale = Math.min(1, max / Math.max(loaded.width, loaded.height));
  const image = scale < 1 ? await ImageManipulator.manipulate(loaded).resize({ width: Math.round(loaded.width * scale) }).renderAsync() : loaded;
  const saved = await image.saveAsync({ format: SaveFormat.WEBP, compress: quality });
  await new File(saved.uri).move(target);
  return { width: image.width, height: image.height };
};

/** Copies a picked or taken picture into permanent storage, with a small version for the galleries. */
const importPhoto = async (uri: string) => {
  const id = randomUUID();
  const full = new File(dir('photos'), `${id}.webp`);
  const size = await store(uri, 2048, 0.88, full);
  await store(full.uri, 600, 0.8, new File(dir('thumbs'), `${id}.webp`));
  return { id, ...size };
};

/** A photo that is not saved yet. If its background was removed, the photo from before comes along: a new file or one that is already saved.
 * cutout holds the taps and strokes, to go on with them later. */
export type NewPhoto = { uri: string; source: { uri: string } | { id: string } | null; cutout?: string | null };

export const savePhoto = async (repo: Repo, { uri, source, cutout = null }: NewPhoto) => {
  let sourceId: string | null = null;
  if (source && 'id' in source) sourceId = source.id;
  else if (source) { const s = await importPhoto(source.uri); await repo.addPhoto(s.id, s.width, s.height); sourceId = s.id; }
  const p = await importPhoto(uri);
  await repo.addPhoto(p.id, p.width, p.height, sourceId, cutout);
  return p.id;
};

/** Puts a photo from a backup in place under its old id. The large one comes last, because it marks the photo as complete. */
export const savePhotoFrom = async (uri: string, id: string) => {
  const small = new File(dir('thumbs'), `${id}.webp`);
  if (small.exists) small.delete(); // left over from an interrupted restore
  await store(uri, 600, 0.8, small);
  await new File(uri).copy(new File(dir('photos'), `${id}.webp`));
};

/** Cuts out a part of a photo into a temporary file. */
export const cropPhoto = async (uri: string, rect: Rect) => {
  const loaded = await ImageManipulator.manipulate(uri).renderAsync();
  const image = await ImageManipulator.manipulate(loaded).crop(toPixels(rect, loaded.width, loaded.height)).renderAsync();
  return (await image.saveAsync({ format: SaveFormat.WEBP, compress: 0.95 })).uri;
};
