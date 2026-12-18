import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { AccountMovement, CopilotConversationMessage } from "@izipark/contracts";

import { useAuth } from "../auth/AuthProvider";
import { Action, AppIcon, AppText, BrandMark, Screen, StatePanel, Surface } from "../components";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import { loadAccountMovements } from "./accountMovements";
import type { RootStackScreenProps } from "./types";

export function MovementsScreen({ navigation }: RootStackScreenProps<"Movements">) {
  const { darkMode } = useAppExperience();
  const { session } = useAuth();
  const [movements, setMovements] = useState<AccountMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError("");
    try {
      const result = await loadAccountMovements(session.access_token);
      setMovements(result.movements);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "No pudimos cargar Movimientos.",
      );
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver a Mi cuenta"
          onPress={() => navigation.goBack()}
          style={[styles.backButton, darkMode && styles.backButtonDark]}
        >
          <AppIcon name="arrow-left" size={22} color={darkMode ? darkColors.accent : colors.primary} />
        </Pressable>
        <BrandMark />
      </View>
      <View style={styles.heading}>
        <AppText color="primary" variant="caption" style={styles.kicker}>
          TU ACTIVIDAD
        </AppText>
        <AppText variant="display">Movimientos</AppText>
        <AppText color="muted">
          Viajes, garages visitados y dónde dejaste el auto, ordenados por fecha.
        </AppText>
      </View>

      {loading ? (
        <StatePanel
          kind="loading"
          title="Cargando movimientos"
          description="Estamos buscando tu actividad reciente."
        />
      ) : error ? (
        <StatePanel
          kind="error"
          title="No pudimos cargar los movimientos"
          description={error}
          action={<Action label="Reintentar" onPress={() => void refresh()} />}
        />
      ) : movements.length ? (
        <View style={styles.list}>
          {movements.map((movement) => (
            <MovementCard
              key={movement.id}
              movement={movement}
              onResume={() => {
                if (movement.kind === "copilot_conversation") {
                  const context = movement.details.context;
                  navigation.navigate("Copilot", {
                    resumeConversationId: movement.referenceId,
                    resumeMessages: readConversationMessages(movement),
                    ...(typeof context === "object" &&
                    context !== null &&
                    "destinationId" in context &&
                    typeof context.destinationId === "string"
                      ? { resumeDestinationId: context.destinationId }
                      : {}),
                    ...(typeof context === "object" &&
                    context !== null &&
                    "optionIds" in context &&
                    Array.isArray(context.optionIds)
                      ? {
                          resumeOptionIds: context.optionIds.filter(
                            (id): id is string => typeof id === "string",
                          ),
                        }
                      : {}),
                    ...(typeof context === "object" &&
                    context !== null &&
                    "hostMode" in context &&
                    context.hostMode === true
                      ? { hostMode: true }
                      : {}),
                  });
                } else if (movement.kind === "parked_location") {
                  navigation.navigate("Copilot", {
                    initialPrompt: "¿Dónde dejé el auto?",
                  });
                }
              }}
            />
          ))}
        </View>
      ) : (
        <StatePanel
          kind="empty"
          title="Todavía no hay movimientos"
          description="Tus estadías, ubicaciones guardadas y conversaciones aparecerán acá durante un mes."
          action={<Action
            label="Volver a explorar"
            onPress={() => navigation.navigate("Home")}
            variant="secondary"
          />}
        />
      )}
      <AppText color="muted" variant="caption" style={styles.retention}>
        Los movimientos se conservan durante un mes.
      </AppText>
    </Screen>
  );
}

function MovementCard({
  movement,
  onResume,
}: {
  movement: AccountMovement;
  onResume: () => void;
}) {
  const { darkMode } = useAppExperience();
  const [expanded, setExpanded] = useState(false);
  const isVisit = movement.kind === "garage_visit";
  const isConversation = movement.kind === "copilot_conversation";
  const isParkedLocation = movement.kind === "parked_location";
  const stars = movement.details.stars;
  const messages = Array.isArray(movement.details.messages)
    ? movement.details.messages.filter(
        (message): message is { role: "user" | "assistant"; content: string } =>
          typeof message === "object" &&
          message !== null &&
          "role" in message &&
          (message.role === "user" || message.role === "assistant") &&
          "content" in message &&
          typeof message.content === "string",
      )
    : [];
  return (
    <Surface style={styles.movementCard}>
        <Pressable
          accessibilityRole={isConversation ? "button" : undefined}
          accessibilityState={isConversation ? { expanded } : undefined}
          disabled={!isConversation}
          onPress={() => setExpanded((value) => !value)}
          style={styles.movementRow}
        >
          <View style={[styles.movementIcon, darkMode && styles.movementIconDark]}>
            <AppIcon
              name={isVisit ? "garage" : isParkedLocation ? "pin" : "info"}
              size={19}
              color={colors.primary}
            />
          </View>
          <View style={styles.movementCopy}>
            <AppText variant="title">{movement.title}</AppText>
            <AppText color="muted" variant="caption">
              {isVisit
                ? "Garage visitado"
                : isParkedLocation
                  ? "Dónde quedó tu auto"
                  : "Conversación con Copilot"}
            </AppText>
          </View>
        </Pressable>
        <View style={styles.movementMeta}>
          <View style={styles.ratingSummary}>
            <AppText color="primary" variant="label">
              {movement.summary}
            </AppText>
            {typeof stars === "number" ? (
              <View
                accessibilityLabel={`${stars} de 5 estrellas`}
                accessibilityRole="image"
                style={styles.ratingIcons}
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <AppIcon
                    key={index}
                    name="star"
                    size={13}
                    color={darkMode ? darkColors.accent : colors.accentStrong}
                    filled={index < stars}
                  />
                ))}
              </View>
            ) : null}
          </View>
          <AppText color="muted" variant="caption">
            {new Date(movement.createdAt).toLocaleString("es-AR", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </AppText>
          {isParkedLocation ? (
            <AppText color="muted" variant="caption">
              Referencia informativa · se elimina al cumplirse un mes
            </AppText>
          ) : null}
        </View>
        {expanded && isConversation && messages.length ? (
          <View style={styles.messageList}>
            {messages.map((message, index) => (
              <View
                key={`${movement.id}-${index}`}
                style={[
                  styles.messageBubble,
                  message.role === "assistant" && styles.assistantBubble,
                  darkMode && styles.messageBubbleDark,
                  darkMode && message.role === "assistant" && styles.assistantBubbleDark,
                ]}
              >
                <AppText color="muted" variant="caption">
                  {message.role === "assistant" ? "Copilot" : "Vos"}
                </AppText>
                <AppText>{message.content}</AppText>
              </View>
            ))}
          </View>
        ) : null}
        {isConversation ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded((value) => !value)}
          >
          <AppText color="primary" variant="caption">
            {expanded ? "Ocultar conversación" : "Ver conversación"}
          </AppText>
          </Pressable>
        ) : null}
        {isConversation || isParkedLocation ? (
          <Action
            label={isConversation ? "Retomar con Copilot" : "Preguntarle a Copilot"}
            icon={<AppIcon name="arrow-right" color={colors.onPrimary} />}
            onPress={onResume}
          />
        ) : null}
      </Surface>
  );
}

function readConversationMessages(
  movement: AccountMovement,
): CopilotConversationMessage[] {
  const rawMessages = movement.details.messages;
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages.flatMap((value) => {
    if (
      typeof value !== "object" ||
      value === null ||
      !("role" in value) ||
      (value.role !== "user" && value.role !== "assistant") ||
      !("content" in value) ||
      typeof value.content !== "string"
    ) {
      return [];
    }
    return [
      {
        role: value.role,
        content: value.content,
        createdAt:
          "createdAt" in value && typeof value.createdAt === "string"
            ? value.createdAt
            : movement.createdAt,
        ...( "optionIds" in value && Array.isArray(value.optionIds)
          ? {
              optionIds: value.optionIds.filter(
                (id: unknown): id is string => typeof id === "string",
              ),
            }
          : {}),
        ...( "hostTask" in value &&
        typeof value.hostTask === "object" &&
        value.hostTask !== null &&
        "label" in value.hostTask &&
        typeof value.hostTask.label === "string" &&
        "route" in value.hostTask &&
        (value.hostTask.route === "HostHome" ||
          value.hostTask.route === "HostSetup" ||
          value.hostTask.route === "HostPayouts")
          ? {
              hostTask: {
                label: value.hostTask.label,
                route: value.hostTask.route,
              },
            }
          : {}),
      },
    ];
  });
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xxxl },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  backButton: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  backButtonDark: {
    backgroundColor: darkColors.surface,
    borderColor: darkColors.accent,
  },
  heading: { gap: spacing.xs },
  kicker: { letterSpacing: 1.1 },
  stateCard: { gap: spacing.md },
  error: { color: "#8E2D25" },
  list: { gap: spacing.md },
  movementCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  movementRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  movementIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  movementIconDark: { backgroundColor: darkColors.primaryMuted },
  movementCopy: { flex: 1, gap: spacing.xs },
  movementMeta: {
    gap: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  ratingSummary: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" },
  ratingIcons: { flexDirection: "row", alignItems: "center", gap: 1 },
  messageList: { gap: spacing.sm },
  messageBubble: {
    gap: spacing.xs,
    alignSelf: "flex-start",
    maxWidth: "92%",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  messageBubbleDark: { backgroundColor: darkColors.background },
  assistantBubble: {
    alignSelf: "flex-end",
    backgroundColor: colors.primaryMuted,
  },
  assistantBubbleDark: { backgroundColor: darkColors.primaryMuted },
  emptyCard: { alignItems: "flex-start", gap: spacing.md, backgroundColor: colors.resultCard },
  emptyIcon: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  emptyCopy: { lineHeight: 20 },
  retention: { textAlign: "center" },
});
