import { useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";

import { useAuth } from "../auth/AuthProvider";
import {
  Action,
  AnimatedPressable,
  AppText,
  Screen,
  Surface,
  TextField,
} from "../components";
import { colors, radii, spacing } from "../theme";
import { saveClientIssueReport } from "./clientFeedback";
import type { ClientIssueAttachment, ReportCategory } from "./clientFeedback";
import type { RootStackScreenProps } from "./types";

const categories: { id: ReportCategory; label: string }[] = [
  { id: "place_information", label: "Dato de un estacionamiento" },
  { id: "app_problem", label: "Problema con la app" },
  { id: "account_security", label: "Cuenta o seguridad" },
  { id: "other", label: "Otro" },
];

export function ReportIssueScreen({
  navigation,
  route,
}: RootStackScreenProps<"ReportIssue">) {
  const { session } = useAuth();
  const [category, setCategory] = useState<ReportCategory>(
    route.params.category ?? "place_information",
  );
  const [details, setDetails] = useState("");
  const [attachments, setAttachments] = useState<ClientIssueAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const addImages = async () => {
    setMessage("");
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setMessage("Necesitamos permiso para elegir imágenes de tu galería.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, 3 - attachments.length),
        quality: 0.75,
        exif: false,
      });
      if (result.canceled || !result.assets.length) return;
      const directory = FileSystem.documentDirectory;
      if (!directory)
        throw new Error("No está disponible el almacenamiento local.");
      const attachmentDirectory = `${directory}issue-attachments/`;
      await FileSystem.makeDirectoryAsync(attachmentDirectory, {
        intermediates: true,
      });
      const remainingSlots = Math.max(0, 3 - attachments.length);
      const picked: ClientIssueAttachment[] = [];
      for (const [index, asset] of result.assets
        .slice(0, remainingSlots)
        .entries()) {
        if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
          setMessage(
            "Omitimos una imagen de más de 5 MB. Elegí imágenes más livianas.",
          );
          continue;
        }
        const id = `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
        const mimeType = asset.mimeType ?? "image/jpeg";
        const extension = getImageExtension(asset.fileName, mimeType);
        const fileName = asset.fileName ?? `imagen-${index + 1}.${extension}`;
        const uri = `${attachmentDirectory}${id}.${extension}`;
        await FileSystem.copyAsync({ from: asset.uri, to: uri });
        picked.push({ id, uri, fileName, mimeType, fileSize: asset.fileSize });
      }
      setAttachments((current) => [...current, ...picked].slice(0, 3));
      if (picked.length)
        setMessage(
          `${picked.length} imagen${picked.length === 1 ? " agregada" : "es agregadas"}.`,
        );
    } catch {
      setMessage(
        "No pudimos agregar las imágenes. Revisá el espacio disponible e intentá de nuevo.",
      );
    }
  };

  const removeImage = async (attachment: ClientIssueAttachment) => {
    setAttachments((current) =>
      current.filter(({ id }) => id !== attachment.id),
    );
    try {
      await FileSystem.deleteAsync(attachment.uri, { idempotent: true });
    } catch {
      // The reference is removed from the report draft even if local cleanup fails.
    }
  };

  const submit = async () => {
    const trimmed = details.trim();
    if (trimmed.length < 10 && attachments.length === 0) {
      setMessage("Escribí al menos 10 caracteres o agregá una imagen.");
      return;
    }
    setBusy(true);
    try {
      await saveClientIssueReport(session?.user.id ?? "guest", {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        category,
        details: trimmed,
        ...(attachments.length ? { attachments } : {}),
        sourceScreen: route.params.sourceScreen,
        ...(route.params.subjectId
          ? { subjectId: route.params.subjectId }
          : {}),
        ...(route.params.subjectName
          ? { subjectName: route.params.subjectName }
          : {}),
        createdAt: new Date().toISOString(),
        status: "saved_local_demo",
      });
      setMessage(
        "Quedó guardado en este dispositivo como reporte de demostración. Todavía no se envió a soporte.",
      );
      setDetails("");
      setAttachments([]);
    } catch {
      setMessage("No pudimos guardar el reporte. Intentá de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scrollable contentStyle={styles.content}>
      <Surface style={styles.intro}>
        <AppText variant="title">Ayudanos a corregirlo</AppText>
        <AppText color="muted">
          {route.params.subjectName
            ? `Estás reportando algo sobre ${route.params.subjectName}.`
            : "Elegí el tema y describí qué pasó."}
        </AppText>
      </Surface>
      <Surface style={styles.form}>
        <AppText variant="label">¿Qué querés reportar?</AppText>
        <View style={styles.choices}>
          {categories.map((item) => (
            <AnimatedPressable
              key={item.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: category === item.id }}
              onPress={() => setCategory(item.id)}
              style={[
                styles.choice,
                category === item.id && styles.choiceSelected,
              ]}
            >
              <AppText
                color={category === item.id ? "onPrimary" : "primary"}
                variant="label"
              >
                {item.label}
              </AppText>
            </AnimatedPressable>
          ))}
        </View>
        {route.params.subjectName ? (
          <View style={styles.context}>
            <AppText color="primary" variant="caption">
              LUGAR
            </AppText>
            <AppText variant="label">{route.params.subjectName}</AppText>
          </View>
        ) : null}
        <TextField
          label="Contanos qué está mal"
          value={details}
          onChangeText={setDetails}
          placeholder="Por ejemplo: la dirección indicada no coincide…"
          multiline
          numberOfLines={5}
          maxLength={500}
          textAlignVertical="top"
        />
        <AppText color="muted" variant="caption">
          {details.length}/500 · No incluyas datos sensibles.
        </AppText>
        <View style={styles.attachmentSection}>
          <View>
            <AppText variant="label">
              Imágenes adjuntas ({attachments.length}/3)
            </AppText>
            <AppText color="muted" variant="caption">
              Máximo 5 MB por imagen.
            </AppText>
          </View>
          <Action
            label="Elegir imágenes"
            variant="secondary"
            disabled={busy || attachments.length >= 3}
            onPress={() => void addImages()}
          />
          {attachments.length ? (
            <View style={styles.attachmentList}>
              {attachments.map((attachment) => (
                <View key={attachment.id} style={styles.attachment}>
                  <Image
                    source={{ uri: attachment.uri }}
                    style={styles.thumbnail}
                  />
                  <AppText
                    color="muted"
                    variant="caption"
                    numberOfLines={1}
                    style={styles.fileName}
                  >
                    {attachment.fileName}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar ${attachment.fileName}`}
                    onPress={() => void removeImage(attachment)}
                    style={styles.removeAttachment}
                  >
                    <AppText color="onPrimary" variant="label">
                      ×
                    </AppText>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        {message ? (
          <AppText color="primary" accessibilityRole="alert">
            {message}
          </AppText>
        ) : null}
        <Action
          disabled={busy}
          label={busy ? "Guardando…" : "Guardar reporte de prueba"}
          onPress={() => void submit()}
        />
        <Action
          label="Volver"
          variant="secondary"
          onPress={() => navigation.goBack()}
        />
      </Surface>
      <Surface style={styles.notice}>
        <AppText variant="label">Versión de demostración</AppText>
        <AppText color="muted" variant="caption">
          El texto y las imágenes quedan guardados solo en este dispositivo.
          Todavía no llegan al equipo de Izipark ni crea un ticket de soporte.
        </AppText>
      </Surface>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  intro: { gap: spacing.sm, backgroundColor: colors.primaryMuted },
  form: { gap: spacing.md },
  choices: { gap: spacing.sm },
  attachmentSection: { gap: spacing.sm },
  attachmentList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  attachment: { width: 92, gap: spacing.xs, position: "relative" },
  thumbnail: {
    width: 92,
    height: 76,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  fileName: { maxWidth: 92 },
  removeAttachment: {
    position: "absolute",
    top: spacing.xs,
    right: spacing.xs,
    width: 26,
    height: 26,
    borderRadius: radii.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  choice: {
    minHeight: 46,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  choiceSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  context: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMuted,
  },
  notice: { gap: spacing.xs, backgroundColor: colors.surfaceMuted },
});

function getImageExtension(
  fileName: string | null | undefined,
  mimeType: string,
) {
  const filenameExtension = fileName?.split(".").pop()?.toLowerCase();
  if (filenameExtension && /^[a-z0-9]{2,5}$/.test(filenameExtension))
    return filenameExtension;
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/heic") return "heic";
  return "jpg";
}
