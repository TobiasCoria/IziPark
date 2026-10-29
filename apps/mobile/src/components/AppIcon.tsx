import { StyleSheet, View } from "react-native";

export type AppIconName =
  | "search"
  | "pin"
  | "arrow-right"
  | "info"
  | "list"
  | "garage"
  | "payment-card"
  | "user";

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
}

export function AppIcon({ name, size = 20, color = "#146C43" }: AppIconProps) {
  const unit = size / 20;
  const line = Math.max(1.5, 2 * unit);
  const stroke = { backgroundColor: color };

  if (name === "search") {
    return (
      <View accessible={false} style={{ width: size, height: size }}>
        <View
          style={[
            styles.searchLens,
            {
              borderColor: color,
              borderWidth: line,
              width: 13 * unit,
              height: 13 * unit,
              borderRadius: 7 * unit,
            },
          ]}
        />
        <View
          style={[
            styles.searchHandle,
            stroke,
            { width: 8 * unit, height: line },
          ]}
        />
      </View>
    );
  }

  if (name === "pin") {
    return (
      <View
        accessible={false}
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={[
            styles.pinOuter,
            {
              borderColor: color,
              borderWidth: line,
              width: 14 * unit,
              height: 14 * unit,
              borderRadius: 8 * unit,
            },
          ]}
        >
          <View
            style={[
              styles.pinInner,
              {
                backgroundColor: color,
                width: 4 * unit,
                height: 4 * unit,
                borderRadius: 2 * unit,
              },
            ]}
          />
        </View>
        <View
          style={[
            styles.pinTail,
            {
              borderRightColor: color,
              borderBottomColor: color,
              borderRightWidth: line,
              borderBottomWidth: line,
              width: 5 * unit,
              height: 5 * unit,
            },
          ]}
        />
      </View>
    );
  }

  if (name === "arrow-right") {
    return (
      <View
        accessible={false}
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={[
            styles.arrowShaft,
            stroke,
            { width: 12 * unit, height: line },
          ]}
        />
        <View
          style={[styles.arrowTop, stroke, { width: 7 * unit, height: line }]}
        />
        <View
          style={[
            styles.arrowBottom,
            stroke,
            { width: 7 * unit, height: line },
          ]}
        />
      </View>
    );
  }

  if (name === "info") {
    return (
      <View
        accessible={false}
        style={[
          styles.infoCircle,
          {
            width: size,
            height: size,
            borderColor: color,
            borderWidth: line,
            borderRadius: size / 2,
          },
        ]}
      >
        <View
          style={[styles.infoStem, stroke, { width: line, height: 6 * unit }]}
        />
        <View
          style={[
            styles.infoDot,
            stroke,
            { width: line, height: line, borderRadius: line },
          ]}
        />
      </View>
    );
  }

  if (name === "list") {
    return (
      <View
        accessible={false}
        style={{
          width: size,
          height: size,
          justifyContent: "center",
          gap: 3 * unit,
        }}
      >
        {[0, 1, 2].map((item) => (
          <View key={item} style={[styles.listRow, { gap: 3 * unit }]}>
            <View
              style={[
                stroke,
                { width: 2 * unit, height: 2 * unit, borderRadius: unit },
              ]}
            />
            <View
              style={[
                stroke,
                { width: 12 * unit, height: line, borderRadius: line },
              ]}
            />
          </View>
        ))}
      </View>
    );
  }

  if (name === "user") {
    return (
      <View
        accessible={false}
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={[
            styles.userHead,
            {
              width: 7 * unit,
              height: 7 * unit,
              borderColor: color,
              borderWidth: line,
              borderRadius: 4 * unit,
            },
          ]}
        />
        <View
          style={[
            styles.userBody,
            {
              width: 14 * unit,
              height: 7 * unit,
              borderColor: color,
              borderWidth: line,
              borderTopLeftRadius: 7 * unit,
              borderTopRightRadius: 7 * unit,
            },
          ]}
        />
      </View>
    );
  }

  if (name === "payment-card") {
    return (
      <View
        accessible={false}
        style={[
          styles.paymentCardIcon,
          {
            width: size,
            height: size * 0.72,
            borderColor: color,
            borderWidth: line,
            borderRadius: 3 * unit,
          },
        ]}
      >
        <View style={[styles.paymentCardIconStripe, stroke]} />
        <View
          style={[
            styles.paymentCardIconChip,
            { backgroundColor: color, borderRadius: unit },
          ]}
        />
      </View>
    );
  }

  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={[
          styles.garageRoofLeft,
          { backgroundColor: color, width: 8 * unit, height: line },
        ]}
      />
      <View
        style={[
          styles.garageRoofRight,
          { backgroundColor: color, width: 8 * unit, height: line },
        ]}
      />
      <View
        style={[
          styles.garageBody,
          {
            borderColor: color,
            borderWidth: line,
            width: 16 * unit,
            height: 11 * unit,
            borderRadius: 2 * unit,
          },
        ]}
      >
        <View
          style={[
            styles.garageDoor,
            { borderColor: color, borderTopWidth: line, width: 7 * unit },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  paymentCardIcon: { justifyContent: "center", gap: 3 },
  paymentCardIconStripe: { width: "100%", height: 2 },
  paymentCardIconChip: { width: 5, height: 4, marginLeft: 2 },
  searchLens: { position: "absolute", top: 1, left: 1 },
  searchHandle: {
    position: "absolute",
    right: 1,
    bottom: 3,
    borderRadius: 2,
    transform: [{ rotate: "45deg" }],
  },
  pinOuter: {
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
    backgroundColor: "white",
  },
  pinInner: {},
  pinTail: {
    position: "absolute",
    bottom: 2,
    transform: [{ rotate: "45deg" }],
    backgroundColor: "white",
  },
  arrowShaft: { position: "absolute", left: 3, borderRadius: 2 },
  arrowTop: {
    position: "absolute",
    right: 3,
    top: 6,
    borderRadius: 2,
    transform: [{ rotate: "45deg" }],
  },
  arrowBottom: {
    position: "absolute",
    right: 3,
    bottom: 6,
    borderRadius: 2,
    transform: [{ rotate: "-45deg" }],
  },
  infoCircle: { alignItems: "center", justifyContent: "center", gap: 2 },
  infoStem: { borderRadius: 2 },
  infoDot: {},
  listRow: { flexDirection: "row", alignItems: "center" },
  garageRoofLeft: {
    position: "absolute",
    top: 3,
    left: 2,
    transform: [{ rotate: "-25deg" }],
  },
  garageRoofRight: {
    position: "absolute",
    top: 3,
    right: 2,
    transform: [{ rotate: "25deg" }],
  },
  garageBody: {
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 2,
  },
  garageDoor: {},
  userHead: {
    marginBottom: 2,
  },
  userBody: {
    borderBottomWidth: 0,
  },
});
