import { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";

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
import type {
  DemoFinanceMovement,
  DemoFinanceStatus,
  DemoHostFinance,
} from "./demoHostFinance";
import {
  getAvailableHostBalance,
  loadDemoHostFinance,
  saveDemoHostFinance,
} from "./demoHostFinance";
import type { RootStackScreenProps } from "./types";

export function HostPayoutsScreen({
  navigation,
}: RootStackScreenProps<"HostPayouts">) {
  const { darkMode } = useAppExperience();
  const { session } = useAuth();
  const ownerId = session?.user.id;
  const [finance, setFinance] = useState<DemoHostFinance>({
    payoutMethod: null,
    movements: [],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [methodOpen, setMethodOpen] = useState(false);
  const [methodLabel, setMethodLabel] = useState("");
  const [methodCbu, setMethodCbu] = useState("");
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [demoAmount, setDemoAmount] = useState("");

  useEffect(() => {
    if (!ownerId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void loadDemoHostFinance(ownerId)
      .then((saved) => {
        if (active) setFinance(saved);
      })
      .catch(() => {
        if (active) setError("No pudimos cargar los datos de demostración.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ownerId]);

  const availableBalance = getAvailableHostBalance(finance);
  const pendingEarnings = finance.movements
    .filter(
      (movement) =>
        movement.type === "earning" && movement.status === "pending",
    )
    .reduce((total, movement) => total + movement.amountArs, 0);
  const inProgressWithdrawals = finance.movements
    .filter(
      (movement) =>
        movement.type === "withdrawal" &&
        (movement.status === "pending" || movement.status === "approved"),
    )
    .reduce((total, movement) => total + movement.amountArs, 0);

  const persist = useCallback(
    async (next: DemoHostFinance) => {
      if (!ownerId) return false;
      setBusy(true);
      setError("");
      try {
        await saveDemoHostFinance(ownerId, next);
        setFinance(next);
        return true;
      } catch {
        setError("No pudimos guardar los cambios de demostración.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [ownerId],
  );

  const saveMethod = async () => {
    const label = methodLabel.trim();
    const cbu = methodCbu.replace(/\D/g, "");
    if (label.length < 2) {
      setError("Escribí un nombre para identificar el medio de cobro.");
      return;
    }
    if (cbu.length !== 22) {
      setError("Para esta prueba, el CBU debe tener 22 dígitos.");
      return;
    }
    const payoutMethod = {
      label,
      cbuLastFour: cbu.slice(-4),
      updatedAt: new Date().toISOString(),
    };
    if (await persist({ ...finance, payoutMethod })) setMethodOpen(false);
  };

  const simulateEarning = async () => {
    const amount = Math.round(Number(demoAmount.replace(/[^\d]/g, "")));
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 10_000_000) {
      setError("Ingresá un importe de prueba entre ARS 1 y ARS 10.000.000.");
      return;
    }
    const movement: DemoFinanceMovement = {
      id: `earning-${Date.now()}`,
      type: "earning",
      status: "pending",
      amountArs: amount,
      title: "Estadía finalizada · demo",
      createdAt: new Date().toISOString(),
    };
    if (
      await persist({ ...finance, movements: [movement, ...finance.movements] })
    )
      setDemoAmount("");
  };

  const requestWithdrawal = async () => {
    const amount = Math.round(Number(withdrawAmount.replace(/[^\d]/g, "")));
    if (!finance.payoutMethod?.cbuLastFour) {
      setError("Primero agregá un CBU de prueba de 22 dígitos.");
      return;
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      setError("Ingresá un importe válido para el retiro.");
      return;
    }
    if (amount > availableBalance) {
      setError("El importe supera el saldo disponible.");
      return;
    }
    const movement: DemoFinanceMovement = {
      id: `withdrawal-${Date.now()}`,
      type: "withdrawal",
      status: "pending",
      amountArs: amount,
      title: `Retiro solicitado · ${finance.payoutMethod.label}`,
      createdAt: new Date().toISOString(),
    };
    if (
      await persist({ ...finance, movements: [movement, ...finance.movements] })
    ) {
      setWithdrawAmount("");
      setWithdrawOpen(false);
    }
  };

  const advanceMovement = async (
    movement: DemoFinanceMovement,
    status: DemoFinanceStatus,
  ) => {
    const next = finance.movements.map((item) =>
      item.id === movement.id ? { ...item, status } : item,
    );
    await persist({ ...finance, movements: next });
  };

  if (!session) {
    return (
      <Screen contentStyle={styles.content}>
        <Surface style={styles.card}>
          <AppText variant="title">Iniciá sesión como anfitrión</AppText>
          <Action label="Volver" onPress={() => navigation.goBack()} />
        </Surface>
      </Screen>
    );
  }

  return (
    <Screen scrollable contentStyle={styles.content}>
      <View style={styles.brandRow}>
        <Action
          label="Volver"
          variant="secondary"
          onPress={() => navigation.goBack()}
          style={styles.backAction}
        />
        <BrandMark />
        <View>
          <AppText variant="label">IZIPARK</AppText>
          <AppText color="muted" variant="caption">
            ANFITRIÓN
          </AppText>
        </View>
      </View>
      <View style={styles.pageHeading}>
        <AppText color="primary" variant="caption" style={styles.eyebrow}>
          FINANZAS DEL GARAGE
        </AppText>
        <AppText variant="display">Cobros y retiros</AppText>
        <AppText color="muted">
          Consultá tus movimientos de prueba y prepará un retiro simulado.
        </AppText>
      </View>

      <Surface elevated style={styles.balanceCard}>
        <View style={styles.balanceHeading}>
          <View style={styles.balanceIcon}>
            <AppIcon name="payment-card" size={21} color={colors.primary} />
          </View>
          <AppText
            color="onPrimaryMuted"
            variant="caption"
            style={styles.balanceCaption}
          >
            DISPONIBLE PARA RETIRAR · DEMO
          </AppText>
        </View>
        <AppText
          color="onPrimary"
          variant="display"
          style={styles.balanceValue}
        >
          {loading ? "—" : formatArs(availableBalance)}
        </AppText>
        <View style={styles.balanceSplit}>
          <BalanceMetric
            label="Por liquidar"
            value={loading ? "—" : formatArs(pendingEarnings)}
          />
          <View style={styles.metricDivider} />
          <BalanceMetric
            label="Retiros en curso"
            value={loading ? "—" : formatArs(inProgressWithdrawals)}
          />
        </View>
      </Surface>

      <Surface style={[styles.methodCard, darkMode && styles.methodCardDark]}>
        <View style={styles.sectionHeading}>
          <View style={[styles.sectionIcon, darkMode && styles.sectionIconDark]}>
            <AppIcon name="payment-card" size={19} color={colors.primary} />
          </View>
          <View style={styles.sectionCopy}>
            <AppText variant="title">Medio de cobro</AppText>
            <AppText color="muted" variant="caption">
              CBU de destino para retiros
            </AppText>
          </View>
        </View>
        {methodOpen ? (
          <>
            <TextField
              disabled={busy}
              label="Nombre para identificarlo"
              onChangeText={setMethodLabel}
              placeholder="Ej.: Mi cuenta bancaria"
              value={methodLabel}
            />
            <TextField
              autoCapitalize="none"
              disabled={busy}
              hint="22 dígitos. Solo se guarda la terminación; no se realiza una transferencia."
              keyboardType="number-pad"
              label="CBU de prueba"
              maxLength={27}
              onChangeText={(value) => setMethodCbu(formatCbu(value))}
              placeholder="0000 0000 0000 0000 0000 00"
              value={methodCbu}
            />
            <View style={styles.actionRow}>
              <View style={styles.actionFlex}>
                <Action
                  disabled={busy}
                  label="Guardar CBU de prueba"
                  onPress={() => void saveMethod()}
                />
              </View>
              <View style={styles.actionFlex}>
                <Action
                  disabled={busy}
                  label="Cancelar"
                  variant="secondary"
                  onPress={() => {
                    setMethodOpen(false);
                    setError("");
                  }}
                />
              </View>
            </View>
          </>
        ) : finance.payoutMethod ? (
          <View style={[styles.savedMethod, darkMode && styles.savedMethodDark]}>
            <View style={[styles.aliasIcon, darkMode && styles.aliasIconDark]}>
              <AppText color="primary" variant="label">
                CBU
              </AppText>
            </View>
            <View style={styles.methodCopy}>
              <AppText variant="label">{finance.payoutMethod.label}</AppText>
              <AppText color="muted" variant="caption">
                {finance.payoutMethod.cbuLastFour
                  ? `Termina en ${finance.payoutMethod.cbuLastFour}`
                  : `Alias anterior: ${finance.payoutMethod.alias}`}
              </AppText>
            </View>
            <Action
              label="Editar"
              variant="secondary"
              onPress={() => {
                setMethodLabel(finance.payoutMethod?.label ?? "");
                setMethodCbu("");
                setMethodOpen(true);
              }}
              style={styles.editMethodAction}
            />
          </View>
        ) : (
          <>
            <AppText color="muted" variant="caption">
              Agregá un CBU de prueba para recorrer las solicitudes de retiro.
              No se realizan transferencias.
            </AppText>
            <Action
              label="Agregar CBU de retiro"
              variant="secondary"
              onPress={() => {
                setMethodLabel("");
                setMethodCbu("");
                setMethodOpen(true);
              }}
            />
          </>
        )}
      </Surface>

      <Surface style={[styles.withdrawCard, darkMode && styles.withdrawCardDark]}>
        <View style={styles.sectionHeading}>
          <View style={styles.withdrawIcon}>
            <AppIcon name="arrow-right" size={19} color={colors.onPrimary} />
          </View>
          <View style={styles.sectionCopy}>
            <AppText variant="title">Solicitar retiro</AppText>
            <AppText color="muted" variant="caption">
              El saldo de prueba se reserva mientras está pendiente.
            </AppText>
          </View>
        </View>
        {withdrawOpen ? (
          <>
            <TextField
              disabled={busy}
              hint={`Máximo disponible: ${formatArs(availableBalance)}`}
              keyboardType="number-pad"
              label="Importe en pesos"
              onChangeText={setWithdrawAmount}
              placeholder="Ej.: 5000"
              value={withdrawAmount}
            />
            {finance.payoutMethod?.cbuLastFour ? (
              <AppText color="muted" variant="caption">
                Destino: {finance.payoutMethod.label} · CBU ····{" "}
                {finance.payoutMethod.cbuLastFour}
              </AppText>
            ) : (
              <AppText color="accent" variant="caption">
                Primero agregá un CBU de prueba.
              </AppText>
            )}
            <Action
              disabled={
                busy ||
                !finance.payoutMethod?.cbuLastFour ||
                availableBalance <= 0
              }
              label={busy ? "Enviando…" : "Confirmar solicitud demo"}
              onPress={() => void requestWithdrawal()}
            />
            <Action
              disabled={busy}
              label="Cancelar"
              variant="secondary"
              onPress={() => {
                setWithdrawOpen(false);
                setError("");
              }}
            />
          </>
        ) : (
          <>
            <Action
              disabled={loading || busy || availableBalance <= 0}
              label={
                availableBalance > 0
                  ? "Solicitar un retiro"
                  : "Saldo disponible: ARS 0"
              }
              onPress={() => {
                setWithdrawOpen(true);
                setError("");
              }}
            />
            {!finance.payoutMethod?.cbuLastFour ? (
              <AppText color="muted" variant="caption">
                Vas a necesitar guardar un CBU de prueba para solicitarlo.
              </AppText>
            ) : null}
          </>
        )}
      </Surface>

      <View style={styles.movementsHeading}>
        <AppText variant="title">Movimientos</AppText>
        <View style={[styles.countPill, darkMode && styles.countPillDark]}>
          <AppText color="primary" variant="caption">
            {finance.movements.length}
          </AppText>
        </View>
      </View>
      {loading ? (
        <AppText color="muted">Cargando movimientos…</AppText>
      ) : finance.movements.length ? (
        finance.movements.map((movement) => (
          <MovementCard
            key={movement.id}
            movement={movement}
            busy={busy}
            darkMode={darkMode}
            onAdvance={(status) => void advanceMovement(movement, status)}
          />
        ))
      ) : (
        <Surface style={[styles.emptyState, darkMode && styles.emptyStateDark]}>
          <View style={styles.emptyIcon}>
            <AppIcon name="list" size={22} color={colors.primary} />
          </View>
          <AppText variant="label">Todavía no hay movimientos</AppText>
          <AppText color="muted" variant="caption" style={styles.emptyCopy}>
            Las liquidaciones aparecerán cuando finalice una estadía. Podés
            crear una estadía ficticia abajo para recorrer el flujo.
          </AppText>
        </Surface>
      )}

      <Surface style={[styles.demoTools, darkMode && styles.demoToolsDark]}>
        <View style={styles.sectionHeading}>
          <View style={styles.demoIcon}>
            <AppIcon name="info" size={18} color={colors.primary} />
          </View>
          <View style={styles.sectionCopy}>
            <AppText variant="label">Controles de demostración</AppText>
            <AppText color="muted" variant="caption">
              No se cobran ni transfieren fondos reales.
            </AppText>
          </View>
        </View>
        <TextField
          disabled={busy}
          hint="Importe ilustrativo; no define una tarifa ni una liquidación real."
          keyboardType="number-pad"
          label="Monto ficticio de estadía (ARS)"
          onChangeText={setDemoAmount}
          placeholder="Ej.: 7000"
          value={demoAmount}
        />
        <Action
          disabled={busy}
          label="Simular estadía finalizada"
          variant="secondary"
          onPress={() => void simulateEarning()}
        />
      </Surface>

      <Surface style={[styles.disclaimer, darkMode && styles.disclaimerDark]}>
        <AppText variant="label">Solo demostración</AppText>
        <AppText color="muted" variant="caption">
          Los datos se guardan localmente en este dispositivo. No se conecta a
          Mercado Pago ni a un banco. Comisión, tiempos de acreditación y
          política de retiros todavía no están definidos.
        </AppText>
      </Surface>
      {error ? (
        <AppText accessibilityRole="alert" style={styles.error}>
          {error}
        </AppText>
      ) : null}
    </Screen>
  );
}

function BalanceMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.balanceMetric}>
      <AppText color="onPrimaryMuted" variant="caption">
        {label}
      </AppText>
      <AppText color="onPrimary" variant="label">
        {value}
      </AppText>
    </View>
  );
}

function MovementCard({
  movement,
  busy,
  darkMode,
  onAdvance,
}: {
  movement: DemoFinanceMovement;
  busy: boolean;
  darkMode: boolean;
  onAdvance: (status: DemoFinanceStatus) => void;
}) {
  const isEarning = movement.type === "earning";
  const status = statusLabel(movement.status);
  return (
    <Surface style={[styles.movementCard, darkMode && styles.movementCardDark]}>
      <View style={styles.movementTop}>
        <View
          style={[
            styles.movementIcon,
            isEarning ? styles.earningIcon : styles.withdrawalIcon,
            darkMode && (isEarning ? styles.earningIconDark : styles.withdrawalIconDark),
          ]}
        >
          <AppIcon
            name={isEarning ? "arrow-right" : "payment-card"}
            size={18}
            color={isEarning ? colors.primary : colors.accent}
          />
        </View>
        <View style={styles.movementCopy}>
          <AppText variant="label" numberOfLines={1}>
            {movement.title}
          </AppText>
          <AppText color="muted" variant="caption">
            {formatDate(movement.createdAt)} · {status}
          </AppText>
        </View>
        <AppText
          color={isEarning ? "primary" : "accent"}
          variant="label"
          style={styles.amount}
        >
          {isEarning ? "+" : "−"}
          {formatArs(movement.amountArs)}
        </AppText>
      </View>
      {movement.status === "pending" && isEarning ? (
        <Action
          disabled={busy}
          label="Simular acreditación"
          variant="secondary"
          onPress={() => onAdvance("available")}
        />
      ) : null}
      {movement.status === "pending" && !isEarning ? (
        <Action
          disabled={busy}
          label="Simular aprobación"
          variant="secondary"
          onPress={() => onAdvance("approved")}
        />
      ) : null}
      {movement.status === "approved" && !isEarning ? (
        <Action
          disabled={busy}
          label="Simular transferencia"
          variant="secondary"
          onPress={() => onAdvance("transferred")}
        />
      ) : null}
    </Surface>
  );
}

function statusLabel(status: DemoFinanceStatus) {
  return {
    pending: "Pendiente",
    available: "Disponible",
    approved: "Aprobado · demo",
    transferred: "Transferido · demo",
  }[status];
}

function formatArs(value: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Fecha no disponible"
    : date.toLocaleDateString("es-AR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

function formatCbu(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 22)
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  brandRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  backAction: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
  },
  pageHeading: { gap: spacing.sm },
  eyebrow: { fontWeight: "800", letterSpacing: 1.1 },
  balanceCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderColor: colors.primaryPressed,
    borderRadius: 20,
    backgroundColor: colors.primaryPressed,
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
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  balanceCaption: { flex: 1, fontWeight: "800", letterSpacing: 0.65 },
  balanceValue: { fontSize: 30, lineHeight: 36, fontVariant: ["tabular-nums"] },
  balanceSplit: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: "#4B8062",
  },
  balanceMetric: { flex: 1, gap: spacing.xs },
  metricDivider: { width: 1, height: 34, backgroundColor: "#4B8062" },
  methodCard: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surface },
  methodCardDark: { backgroundColor: darkColors.surface, borderColor: darkColors.border },
  withdrawCard: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.resultCard },
  withdrawCardDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sectionIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  sectionIconDark: { backgroundColor: darkColors.primaryMuted },
  withdrawIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  sectionCopy: { flex: 1, minWidth: 0, gap: 2 },
  savedMethod: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  savedMethodDark: { backgroundColor: darkColors.primaryMuted },
  aliasIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.surface,
  },
  aliasIconDark: { backgroundColor: darkColors.surface },
  methodCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  editMethodAction: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  actionRow: { flexDirection: "row", gap: spacing.sm },
  actionFlex: { flex: 1 },
  movementsHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  countPill: {
    minWidth: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  countPillDark: { backgroundColor: darkColors.primaryMuted },
  movementCard: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surface },
  movementCardDark: { backgroundColor: darkColors.surface, borderColor: darkColors.border },
  movementTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  movementIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
  },
  earningIcon: { backgroundColor: colors.primaryMuted },
  withdrawalIcon: { backgroundColor: colors.accentMuted },
  earningIconDark: { backgroundColor: darkColors.primaryMuted },
  withdrawalIconDark: { backgroundColor: "#493A25" },
  movementCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  amount: { fontVariant: ["tabular-nums"], fontSize: 13 },
  emptyState: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    backgroundColor: colors.resultCard,
  },
  emptyStateDark: {
    backgroundColor: darkColors.resultCard,
    borderColor: darkColors.resultCardBorder,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  emptyCopy: { textAlign: "center" },
  demoTools: {
    gap: spacing.md,
    borderColor: "#D9C497",
    backgroundColor: "#FFF7E8",
  },
  demoToolsDark: {
    borderColor: "#725A32",
    backgroundColor: "#30281D",
  },
  demoIcon: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  disclaimer: {
    gap: spacing.sm,
    borderColor: colors.infoBorder,
    backgroundColor: colors.infoSurface,
  },
  disclaimerDark: {
    borderColor: darkColors.infoBorder,
    backgroundColor: darkColors.infoSurface,
  },
  card: { gap: spacing.md },
  error: { color: "#8E2D25" },
});
