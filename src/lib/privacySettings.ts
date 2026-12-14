import AsyncStorage from '@react-native-async-storage/async-storage';

const NO_SAVE_KEY = 'trochuyen.noSaveTranscript';

export async function getNoSaveTranscript(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(NO_SAVE_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function setNoSaveTranscript(value: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(NO_SAVE_KEY, value ? '1' : '0');
  } catch {}
}
