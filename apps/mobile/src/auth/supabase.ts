import "react-native-get-random-values";
import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import * as aesjs from "aes-js";
import * as SecureStore from "expo-secure-store";

class EncryptedSessionStorage {
  async getItem(key: string): Promise<string | null> {
    const encrypted = await AsyncStorage.getItem(key);
    const encryptionKey = await SecureStore.getItemAsync(`${key}.key`);

    if (!encrypted || !encryptionKey) {
      return null;
    }

    const cipher = new aesjs.ModeOfOperation.ctr(
      aesjs.utils.hex.toBytes(encryptionKey),
      new aesjs.Counter(1),
    );

    return aesjs.utils.utf8.fromBytes(
      cipher.decrypt(aesjs.utils.hex.toBytes(encrypted)),
    );
  }

  async setItem(key: string, value: string): Promise<void> {
    const encryptionKey = crypto.getRandomValues(new Uint8Array(32));
    const cipher = new aesjs.ModeOfOperation.ctr(
      encryptionKey,
      new aesjs.Counter(1),
    );
    const encrypted = cipher.encrypt(aesjs.utils.utf8.toBytes(value));

    await SecureStore.setItemAsync(
      `${key}.key`,
      aesjs.utils.hex.fromBytes(encryptionKey),
    );
    await AsyncStorage.setItem(key, aesjs.utils.hex.fromBytes(encrypted));
  }

  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
    await SecureStore.deleteItemAsync(`${key}.key`);
  }
}

const projectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const testPhone = process.env.EXPO_PUBLIC_SUPABASE_TEST_PHONE?.replace(/[\s().-]/g, "");

const looksConfigured = Boolean(
  projectUrl &&
    publishableKey &&
    !projectUrl.includes("YOUR_PROJECT_REF") &&
    !publishableKey.includes("YOUR_SUPABASE_PUBLISHABLE_KEY"),
);

export const isSupabaseConfigured = looksConfigured;
export const isPhoneAuthConfigured = Boolean(
  looksConfigured && testPhone && /^\+[1-9]\d{7,14}$/.test(testPhone),
);
export const supabaseTestPhone = testPhone ?? null;

export const supabase = isSupabaseConfigured
  ? createClient(projectUrl!, publishableKey!, {
      auth: {
        storage: new EncryptedSessionStorage(),
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
