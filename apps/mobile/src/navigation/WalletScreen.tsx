import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { StyleSheet, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AppIcon,
  AppText,
  BrandMark,
  Screen,
  Surface,
  TextField,
} from "../components";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "./AppExperience";
import type { DemoWallet, DemoWalletMovement } from "./demoWallet";
import {
  getDemoWalletBalance,
  isValidDemoAmount,
  loadDemoWallet,
  saveDemoWallet,
} from "./demoWallet";
import type { RootStackScreenProps } from "./types";

type WalletAction = "top_up" | "withdrawal" | null;

export function WalletScreen({ navigation }: RootStackScreenProps<"Wallet">) {
  const { session } = useAuth();
  const { darkMode } = useAppExperience();
  const userId = session?.user.id;
  const [wallet, setWallet] = useState<DemoWallet>({
    movements: [],
    cbuLastFour: null,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeAction, setActiveAction] = useState<WalletAction>(null);
  const [amount, setAmount] = useState("");
  const [cbu, setCbu] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const balance = getDemoWalletBalance(wallet);

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        setLoading(false);
        return;
      }
      let active = true;
      setLoading(true);
      void loadDemoWallet(userId)
        .then((saved) => {
          if (active) setWallet(saved);
        })
        .catch(() => {
          if (active) setError("No pudimos cargar tu saldo de demostración.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [userId]),
  );

  const closeAction = () => {
    setActiveAction(null);
    setAmount("");
    setCbu("");
    setError("");
  };

  const submit = async () => {
    if (!userId || !activeAction) return;
    setError("");
    setNotice("");
    const amountArs = isValidDemoAmount(amount);
    if (!amountArs) {
      setError("Ingresá un importe entre ARS 1 y ARS 10.000.000.");
      return;
    }
    if (activeAction === "withdrawal") {
      const digits = cbu.replace(/\D/g, "");
      if (digits.length !== 22) {
        setError("Para esta prueba, el CBU debe tener 22 dígitos.");
        return;
      }
      if (amountArs > balance) {
        setError("El importe supera tu saldo disponible.");
        return;
      }
      const movement: DemoWalletMovement = {
        id: `wallet-withdrawal-${Date.now()}`,
        type: "withdrawal",
        amountArs,
        status: "pending",
        title: "Retiro solicitado · CBU de prueba",
        createdAt: new Date().toISOString(),
        cbuLastFour: digits.slice(-4),
      };
      await persist(
        {
          ...wallet,
          cbuLastFour: digits.slice(-4),
          movements: [movement, ...wallet.movements],
        },
        "Solicitud de retiro simulada. No se envió dinero al banco.",
      );
      return;
    }
    const movement: DemoWalletMovement = {
      id: `wallet-topup-${Date.now()}`,
      type: "top_up",
      amountArs,
      status: "credited",
      title: "Carga de saldo simulada",
      createdAt: new Date().toISOString(),
    };
    await persist(
      { ...wallet, movements: [movement, ...wallet.movements] },
      "Acreditamos saldo ficticio para que pruebes el flujo.",
    );
  };

  const persist = async (next: DemoWallet, success: string) => {
    if (!userId) return;
    setBusy(true);
    try {
      await saveDemoWallet(userId, next);
      setWallet(next);
      setNotice(success);
      closeAction();
    } catch {
      setError("No pudimos guardar el movimiento de demostración.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.header}>
        <Action
          label="Volver"
          variant="secondary"
          onPress={() => navigation.goBack()}
          style={styles.backAction}
        />
        <BrandMark />
        <View style={styles.headerCopy}>
          <AppText variant="label">IZIPARK</AppText>
          <AppText color="muted" variant="caption">
            MI SALDO
          </AppText>
        </View>
      </View>

      <Surface elevated style={[styles.balanceCard, darkMode && styles.balanceCardDark]}>
        <View style={styles.balanceHeading}>
          <View style={styles.balanceIcon}>
            <AppIcon name="payment-card" size={20} color={colors.primary} />
          </View>
          <AppText
            color={darkMode ? "muted" : "onPrimaryMuted"}
            variant="caption"
            style={styles.balanceLabel}
          >
            SALDO DISPONIBLE · DEMO
          </AppText>
        </View>
        <AppText
          color={darkMode ? "default" : "onPrimary"}
          variant="display"
          style={[styles.balanceValue, darkMode && styles.balanceValueDark]}
        >
          {loading ? "—" : formatArs(balance)}
        </AppText>
        <View style={styles.actionRow}>
          <Action
            label="Cargar saldo"
            onPress={() => {
              setActiveAction("top_up");
              setError("");
              setNotice("");
            }}
            style={styles.actionButton}
          />
          <Action
            label="Retirar"
            variant="secondary"
            disabled={balance <= 0 || loading}
            onPress={() => {
              setActiveAction("withdrawal");
              setError("");
              setNotice("");
            }}
            style={styles.actionButton}
          />
        </View>
      </Surface>

      {activeAction ? (
        <Surface style={[styles.formCard, darkMode && styles.cardDark]}>
          <AppText variant="title">
            {activeAction === "top_up"
              ? "Cargar saldo"
              : "Retirar a tu CBU"}
          </AppText>
          {activeAction === "top_up" ? (
            <AppText color="muted" variant="caption">
              Carga demo
            </AppText>
          ) : (
            <AppText color="muted" variant="caption">
              Retiro demo · no se realiza una transferencia
            </AppText>
          )}
          <TextField
            disabled={busy}
            keyboardType="number-pad"
            label="Importe en pesos"
            onChangeText={setAmount}
            placeholder="Ej.: 10000"
            value={amount}
          />
          {activeAction === "withdrawal" ? (
            <TextField
              disabled={busy}
              hint="22 dígitos. La transferencia no se ejecuta."
              keyboardType="number-pad"
              label="CBU de destino"
              maxLength={27}
              onChangeText={(value) => setCbu(formatCbu(value))}
              placeholder="0000 0000 0000 0000 0000 00"
              value={cbu}
            />
          ) : null}
          <View style={styles.actionRow}>
            <Action
              disabled={busy}
              label={
                busy
                  ? "Guardando…"
                  : activeAction === "top_up"
                    ? "Simular carga"
                    : "Solicitar retiro"
              }
              onPress={() => void submit()}
              style={styles.actionButton}
            />
            <Action
              disabled={busy}
              label="Cancelar"
              variant="secondary"
              onPress={closeAction}
              style={styles.actionButton}
            />
          </View>
          {error ? (
            <AppText accessibilityRole="alert" color="accent" variant="caption">
              {error}
            </AppText>
          ) : null}
        </Surface>
      ) : null}

      {notice ? (
        <Surface style={[styles.notice, darkMode && styles.cardDark]}>
          <AppText color="primary" variant="caption">
            {notice}
          </AppText>
        </Surface>
      ) : null}
      {error && !activeAction ? (
        <AppText accessibilityRole="alert" color="accent" variant="caption">
          {error}
        </AppText>
      ) : null}

      <View style={styles.movementsHeading}>
        <AppText variant="title">Movimientos</AppText>
        <AppText color="muted" variant="caption">
          {wallet.movements.length}
        </AppText>
      </View>
      {wallet.movements.length ? (
        wallet.movements.slice(0, 12).map((movement) => (
          <Surface
            key={movement.id}
            style={[styles.movementCard, darkMode && styles.cardDark]}
          >
            <View
              style={[
                styles.movementIcon,
                movement.type === "top_up"
                  ? styles.creditIcon
                  : styles.debitIcon,
                darkMode && styles.movementIconDark,
              ]}
            >
              <AppIcon
                name={
                  movement.type === "top_up" ? "arrow-right" : "payment-card"
                }
                size={17}
                color={colors.primary}
              />
            </View>
            <View style={styles.movementCopy}>
              <AppText variant="label" numberOfLines={1}>
                {movement.title}
              </AppText>
              <AppText color="muted" variant="caption" numberOfLines={1}>
                {formatDate(movement.createdAt)} · {walletStatus(movement.status)}
                {movement.cbuLastFour
                  ? ` · CBU ···· ${movement.cbuLastFour}`
                  : ""}
              </AppText>
            </View>
            <AppText
              color={movement.type === "top_up" ? "primary" : "accent"}
              variant="label"
              style={styles.amount}
            >
              {movement.type === "top_up" ? "+" : "−"}
              {formatArs(movement.amountArs)}
            </AppText>
          </Surface>
        ))
      ) : (
        <Surface style={[styles.emptyCard, darkMode && styles.cardDark]}>
          <AppText variant="label">Todavía no hay movimientos</AppText>
        </Surface>
      )}

      <View style={styles.demoNote}>
        <AppIcon
          name="info"
          size={14}
          color={darkMode ? darkColors.textMuted : colors.textMuted}
        />
        <AppText color="muted" variant="caption" style={styles.disclaimer}>
          Saldo demo
        </AppText>
      </View>
    </Screen>
  );
}

function formatCbu(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 22)
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

function formatArs(value: number) {
  return value.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  });
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
  });
}

function walletStatus(status: DemoWalletMovement["status"]) {
  return status === "credited" ? "Acreditado · demo" : "Pendiente · demo";
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerCopy: { flex: 1 },
  backAction: { minHeight: 40, paddingHorizontal: spacing.md },
  balanceCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderColor: colors.primaryPressed,
    borderRadius: 20,
    backgroundColor: colors.primaryPressed,
  },
  balanceCardDark: {
    borderColor: darkColors.resultCardBorder,
    backgroundColor: darkColors.resultCard,
  },
  balanceHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  balanceIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  balanceLabel: { flex: 1, fontWeight: "800", letterSpacing: 0.6 },
  balanceValue: { fontSize: 29, lineHeight: 34, fontVariant: ["tabular-nums"] },
  balanceValueDark: { color: darkColors.accent },
  actionRow: { flexDirection: "row", gap: spacing.sm },
  actionButton: { flex: 1, minWidth: 0 },
  formCard: { gap: spacing.md, backgroundColor: colors.resultCard },
  cardDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  notice: { paddingVertical: spacing.md, backgroundColor: colors.primaryMuted },
  movementsHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.sm,
  },
  movementCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface,
  },
  movementIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
  },
  creditIcon: { backgroundColor: colors.primaryMuted },
  debitIcon: { backgroundColor: colors.accentMuted },
  movementIconDark: { backgroundColor: darkColors.primaryMuted },
  movementCopy: { flex: 1, minWidth: 0, gap: 2 },
  amount: { fontVariant: ["tabular-nums"], fontSize: 13 },
  emptyCard: { gap: spacing.xs, backgroundColor: colors.resultCard },
  disclaimer: { paddingHorizontal: spacing.xs },
  demoNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
});
