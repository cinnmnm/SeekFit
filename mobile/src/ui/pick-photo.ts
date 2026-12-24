import * as ImagePicker from 'expo-image-picker';
import { showError } from '../data/store.tsx';

/** Returns temporary files. Call importPhoto before keeping them. */
export const pickPhotos = async (from: 'camera' | 'gallery', many = false): Promise<string[]> => {
  try {
    if (from === 'camera') {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) throw new Error('SeekFit may not use the camera. You can allow it in the phone settings.');
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
    const r = from === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(many ? { ...options, allowsMultipleSelection: true, selectionLimit: 20, orderedSelection: true } : options);
    return r.canceled ? [] : r.assets.map((a) => a.uri);
  } catch (e) {
    showError(e);
    return [];
  }
};

/** Photos chosen together, waiting to be described one after another. */
export const photoQueue: { uris: string[]; total: number } = { uris: [], total: 0 };
