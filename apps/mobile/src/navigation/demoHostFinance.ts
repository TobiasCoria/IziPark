import AsyncStorage from "@react-native-async-storage/async-storage";

export type DemoFinanceStatus =
  "pending" | "available" | "approved" | "transferred";
export type DemoFinanceMovementType = "earning" | "withdrawal";

export interface DemoPayoutMethod {
  label: string;
  alias: string;
  updatedAt: string;
}

export interface DemoFinanceMovement {
  id: string;
  type: DemoFinanceMovementType;
  status: DemoFinanceStatus;
  amountArs: number;
  title: string;
  createdAt: string;
}

export interface DemoHostFinance {
  payoutMethod: DemoPayoutMethod | null;
  movements: DemoFinanceMovement[];
}

const storagePrefix = "izipark:demo-host-finance:";

export async function loadDemoHostFinance(
  ownerId: string,
): Promise<DemoHostFinance> {
  const raw = await AsyncStorage.getItem(`${storagePrefix}${ownerId}`);
  if (!raw) return { payoutMethod: null, movements: [] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { payoutMethod: null, movements: [] };
    return {
      payoutMethod: isPayoutMethod(parsed.payoutMethod)
        ? parsed.payoutMethod
        : null,
      movements: Array.isArray(parsed.movements)
        ? parsed.movements.filter(isMovement)
        : [],
    };
  } catch {
    return { payoutMethod: null, movements: [] };
  }
}

export async function saveDemoHostFinance(
  ownerId: string,
  finance: DemoHostFinance,
): Promise<void> {
  await AsyncStorage.setItem(
    `${storagePrefix}${ownerId}`,
    JSON.stringify(finance),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPayoutMethod(value: unknown): value is DemoPayoutMethod {
  if (!isRecord(value)) return false;
  return (
    typeof value.label === "string" &&
    typeof value.alias === "string" &&
    typeof value.updatedAt === "string"
  );
}

function isMovement(value: unknown): value is DemoFinanceMovement {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    (value.type === "earning" || value.type === "withdrawal") &&
    (value.status === "pending" ||
      value.status === "available" ||
      value.status === "approved" ||
      value.status === "transferred") &&
    typeof value.amountArs === "number" &&
    Number.isFinite(value.amountArs) &&
    value.amountArs > 0 &&
    typeof value.title === "string" &&
    typeof value.createdAt === "string"
  );
}
