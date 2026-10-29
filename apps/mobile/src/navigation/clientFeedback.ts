import AsyncStorage from "@react-native-async-storage/async-storage";

export type ReportCategory =
  "place_information" | "app_problem" | "account_security" | "other";

export interface ClientIssueAttachment {
  id: string;
  uri: string;
  fileName: string;
  mimeType: string;
  fileSize?: number;
}

export interface ClientIssueReport {
  id: string;
  category: ReportCategory;
  details: string;
  attachments?: ClientIssueAttachment[];
  sourceScreen: string;
  subjectId?: string;
  subjectName?: string;
  createdAt: string;
  status: "saved_local_demo";
}

const favoritesKey = (userId: string) => `izipark:client-favorites:${userId}`;
const reportsKey = (userId: string) => `izipark:client-reports:${userId}`;

export async function loadClientFavoriteIds(userId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(favoritesKey(userId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export async function saveClientFavoriteIds(
  userId: string,
  ids: string[],
): Promise<void> {
  await AsyncStorage.setItem(
    favoritesKey(userId),
    JSON.stringify([...new Set(ids)]),
  );
}

export async function loadClientIssueReports(
  userId: string,
): Promise<ClientIssueReport[]> {
  try {
    const raw = await AsyncStorage.getItem(reportsKey(userId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isIssueReport) : [];
  } catch {
    return [];
  }
}

export async function saveClientIssueReport(
  userId: string,
  report: ClientIssueReport,
): Promise<void> {
  const existing = await loadClientIssueReports(userId);
  await AsyncStorage.setItem(
    reportsKey(userId),
    JSON.stringify([report, ...existing]),
  );
}

function isIssueReport(value: unknown): value is ClientIssueReport {
  if (typeof value !== "object" || value === null) return false;
  const report = value as Partial<ClientIssueReport>;
  return (
    typeof report.id === "string" &&
    (report.category === "place_information" ||
      report.category === "app_problem" ||
      report.category === "account_security" ||
      report.category === "other") &&
    typeof report.details === "string" &&
    (report.attachments === undefined ||
      (Array.isArray(report.attachments) &&
        report.attachments.every(isIssueAttachment))) &&
    typeof report.sourceScreen === "string" &&
    typeof report.createdAt === "string" &&
    report.status === "saved_local_demo"
  );
}

function isIssueAttachment(value: unknown): value is ClientIssueAttachment {
  if (typeof value !== "object" || value === null) return false;
  const attachment = value as Partial<ClientIssueAttachment>;
  return (
    typeof attachment.id === "string" &&
    typeof attachment.uri === "string" &&
    typeof attachment.fileName === "string" &&
    typeof attachment.mimeType === "string" &&
    (attachment.fileSize === undefined ||
      typeof attachment.fileSize === "number")
  );
}
