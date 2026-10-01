import { Text, View } from "react-native";
import type { ParkingOptionSummary } from "@easypark/contracts";

const sampleOption: ParkingOptionSummary = {
  id: "sample-private-space",
  kind: "private_space",
  title: "Private space near destination",
  destinationDistanceMeters: 120,
};

export default function App() {
  return (
    <View>
      <Text>EasyPark scaffold: {sampleOption.title}</Text>
    </View>
  );
}
