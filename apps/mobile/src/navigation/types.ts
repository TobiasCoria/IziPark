import type { NativeStackScreenProps } from "@react-navigation/native-stack";

export type RootStackParamList = {
  Welcome: undefined;
  CustomerAccess: { mode?: "sign-in" | "sign-up" };
  AccountHome: undefined;
  Home: undefined;
  PhoneAuth: {
    mode: "sign-in" | "sign-up";
    afterAuthRoute?: "AccountHome" | "HostHome" | "HostSetup" | "HostReview";
  };
  EmailAuth: {
    mode: "sign-in" | "sign-up" | "recovery";
    afterAuthRoute?: "AccountHome" | "HostHome" | "HostSetup" | "HostReview";
  };
  ParkingOptionDetail: { optionId: string };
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
