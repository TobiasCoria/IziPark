import AsyncStorage from "@react-native-async-storage/async-storage";

export type DemoWalletMovementType = "top_up" | "withdrawal";

export interface DemoWalletMovement {
  id: string;
  type: DemoWalletMovementType;
  amountArs: number;
  status: "credited" | "pending";
  title: string;
  createdAt: string;
  cbuLastFour?: string;
}

export interface DemoWallet {
  movements: DemoWalletMovement[];
  cbuLastFour: string | null;
}

const keyPrefix = "izipark:demo-wallet:";

export async function loadDemoWallet(userId: string): Promise<DemoWallet> {
  const stored = await AsyncStorage.getItem(`${keyPrefix}${userId}`);
  if (!stored) return { movements: [], cbuLastFour: null };
  try {
    const parsed: unknown = JSON.parse(stored);
    if (typeof parsed !== "object" || parsed === null) {
      return { movements: [], cbuLastFour: null };
    }
    const value = parsed as Partial<DemoWallet>;
    return {
      movements: Array.isArray(value.movements)
        ? value.movements.filter(isMovement)
        : [],
      cbuLastFour:
        typeof value.cbuLastFour === "string" &&
        /^\d{4}$/.test(value.cbuLastFour)
          ? value.cbuLastFour
          : null,
    };
  } catch {
    return { movements: [], cbuLastFour: null };
  }
}

export async function saveDemoWallet(
  userId: string,
  wallet: DemoWallet,
): Promise<void> {
  await AsyncStorage.setItem(`${keyPrefix}${userId}`, JSON.stringify(wallet));
}

export function getDemoWalletBalance(wallet: DemoWallet): number {
  return wallet.movements.reduce(
    (balance, movement) =>
      balance +
      (movement.type === "top_up" ? movement.amountArs : -movement.amountArs),
    0,
  );
}

export function isValidDemoAmount(value: string): number | null {
  const amount = Math.round(Number(value.replace(/[^\d]/g, "")));
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 10_000_000
    ? amount
    : null;
}

function isMovement(value: unknown): value is DemoWalletMovement {
  if (typeof value !== "object" || value === null) return false;
  const movement = value as Partial<DemoWalletMovement>;
  return (
    typeof movement.id === "string" &&
    (movement.type === "top_up" || movement.type === "withdrawal") &&
    Number.isSafeInteger(movement.amountArs) &&
    Number(movement.amountArs) > 0 &&
    (movement.status === "credited" || movement.status === "pending") &&
    typeof movement.title === "string" &&
    typeof movement.createdAt === "string" &&
    (movement.cbuLastFour === undefined || /^\d{4}$/.test(movement.cbuLastFour))
  );
}
