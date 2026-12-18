import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Crosshair,
  Footprints,
  Heart,
  Info,
  List,
  MapPin,
  Menu,
  Mic,
  Route as RouteIcon,
  Search,
  Star,
  UserRound,
  Warehouse,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { colors } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

export type AppIconName =
  | "search"
  | "pin"
  | "arrow-right"
  | "arrow-left"
  | "menu"
  | "info"
  | "list"
  | "garage"
  | "payment-card"
  | "user"
  | "microphone"
  | "volume"
  | "heart"
  | "star"
  | "check"
  | "chevron-down"
  | "chevron-up"
  | "close"
  | "zoom-in"
  | "zoom-out"
  | "locate"
  | "walk"
  | "route";

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  filled?: boolean;
}

const icons: Record<AppIconName, LucideIcon> = {
  search: Search,
  pin: MapPin,
  "arrow-right": ArrowRight,
  "arrow-left": ArrowLeft,
  menu: Menu,
  info: Info,
  list: List,
  garage: Warehouse,
  "payment-card": CreditCard,
  user: UserRound,
  microphone: Mic,
  volume: AudioLines,
  heart: Heart,
  star: Star,
  check: Check,
  "chevron-down": ChevronDown,
  "chevron-up": ChevronUp,
  close: X,
  "zoom-in": ZoomIn,
  "zoom-out": ZoomOut,
  locate: Crosshair,
  walk: Footprints,
  route: RouteIcon,
};

/** Shared Lucide icon wrapper keeps sizing, stroke, fill and dark-mode color consistent. */
export function AppIcon({
  name,
  size = 20,
  color = colors.primary,
  filled = false,
}: AppIconProps) {
  const { darkMode } = useAppExperience();
  const resolvedColor =
    darkMode && color === colors.primary ? darkColors.primaryText : color;
  const Icon = icons[name];

  return (
    <Icon
      accessible={false}
      size={size}
      color={resolvedColor}
      strokeWidth={1.9}
      fill={filled ? resolvedColor : "none"}
    />
  );
}
