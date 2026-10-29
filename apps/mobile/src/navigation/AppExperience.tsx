import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

interface AppExperienceValue {
  destinationChosen: boolean;
  setDestinationChosen: (chosen: boolean) => void;
  profileName: string;
  setProfileName: (name: string) => void;
}

const AppExperienceContext = createContext<AppExperienceValue | null>(null);

export function AppExperienceProvider({ children }: { children: ReactNode }) {
  const [destinationChosen, setDestinationChosen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const value = useMemo(
    () => ({
      destinationChosen,
      setDestinationChosen,
      profileName,
      setProfileName,
    }),
    [destinationChosen, profileName],
  );

  return (
    <AppExperienceContext.Provider value={value}>
      {children}
    </AppExperienceContext.Provider>
  );
}

export function useAppExperience() {
  const context = useContext(AppExperienceContext);
  if (!context) {
    throw new Error(
      "useAppExperience debe usarse dentro de AppExperienceProvider.",
    );
  }
  return context;
}
