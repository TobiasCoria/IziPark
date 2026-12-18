import AsyncStorage from "@react-native-async-storage/async-storage";

import { loadDemoHostSpots } from "./demoHostSpots";

const keyPrefix = "izipark:demo-host-account:";

export async function activateDemoHostAccount(userId: string): Promise<void> {
  await AsyncStorage.setItem(`${keyPrefix}${userId}`, "active");
}

export async function isDemoHostAccountActive(
  userId: string,
): Promise<boolean> {
  if ((await AsyncStorage.getItem(`${keyPrefix}${userId}`)) === "active") {
    return true;
  }
  const spots = await loadDemoHostSpots();
  const hasHostSpots = spots.some(
    (spot) => spot.ownerId === userId && spot.source === "host",
  );
  if (hasHostSpots) await activateDemoHostAccount(userId);
  return hasHostSpots;
}
