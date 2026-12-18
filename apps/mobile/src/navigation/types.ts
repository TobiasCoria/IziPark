import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { CopilotConversationMessage } from "@izipark/contracts";
import type { ParkingOption } from "../home/fixtures";

export type RootStackParamList = {
  Welcome: undefined;
  CustomerAccess: {
    mode?: "sign-in" | "sign-up";
    afterAuthRoute?: "AccountHome" | "HostSetup";
  };
  AccountHome: undefined;
  MainMenu: undefined;
  Wallet: undefined;
  Movements: undefined;
  Home: { navigateToOptionId?: string; startNavigation?: boolean } | undefined;
  Copilot:
    | {
        destination?: string;
        startVoice?: boolean;
        hostMode?: boolean;
        stayId?: string;
        startExtension?: boolean;
        resumeConversationId?: string;
        resumeMessages?: CopilotConversationMessage[];
        resumeDestinationId?: string;
        resumeOptionIds?: string[];
        initialPrompt?: string;
      }
    | undefined;
  PhoneAuth: {
    mode: "sign-in" | "sign-up";
    afterAuthRoute?: "AccountHome" | "HostHome" | "HostSetup" | "HostReview";
  };
  EmailAuth: {
    mode: "sign-in" | "sign-up" | "recovery";
    afterAuthRoute?: "AccountHome" | "HostHome" | "HostSetup" | "HostReview";
  };
  ParkingOptionDetail: { optionId: string; option?: ParkingOption };
  ClientFavorites: undefined;
  ReportIssue: {
    sourceScreen: string;
    subjectId?: string;
    subjectName?: string;
    category?:
      "place_information" | "app_problem" | "account_security" | "other";
  };
  HostSetup: undefined;
  HostReview: undefined;
  HostHome: undefined;
  HostAccount: undefined;
  HostPayouts: undefined;
};

export type RootStackScreenProps<RouteName extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, RouteName>;
