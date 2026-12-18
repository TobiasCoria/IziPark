import { AppState } from "react-native";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";

import {
  isPhoneAuthConfigured,
  isSupabaseConfigured,
  supabase,
  supabaseTestPhone,
} from "./supabase";

type PhoneAuthMode = "sign-in" | "sign-up";

interface AuthContextValue {
  configured: boolean;
  emailConfigured: boolean;
  loading: boolean;
  session: Session | null;
  requestPhoneCode: (phone: string, mode: PhoneAuthMode) => Promise<void>;
  verifyPhoneCode: (phone: string, code: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  requestEmailLink: (email: string, password: string) => Promise<void>;
  verifyEmailCode: (
    email: string,
    code: string,
    type: "signup" | "email_change" | "recovery",
  ) => Promise<void>;
  setPassword: (password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  completePasswordReset: (
    email: string,
    code: string,
    password: string,
  ) => Promise<void>;
  updateProfile: (profile: UserProfile) => Promise<void>;
  loadProfile: () => Promise<UserProfile>;
  loadVehicles: () => Promise<Vehicle[]>;
  createVehicle: (vehicle: VehicleInput) => Promise<void>;
  updateVehicle: (id: string, vehicle: VehicleInput) => Promise<void>;
  setDefaultVehicle: (id: string) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  loadAccountDeletionRequest: () => Promise<AccountDeletionRequest | null>;
  requestAccountDeletion: () => Promise<AccountDeletionRequest>;
  suspendAccountAccess: () => Promise<void>;
  signOutLocally: () => Promise<void>;
  signOut: () => Promise<void>;
}

export interface UserProfile {
  first_name: string;
  last_name: string;
  birth_date: string;
  locality: string;
  car_model: string;
}

export interface Vehicle {
  id: string;
  plate: string;
  make: string;
  model: string;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  dimensions_source: "user_reported" | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehicleInput {
  plate: string;
  make: string;
  model: string;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
}

export interface AccountDeletionRequest {
  id: string;
  status: string;
  created_at: string;
}

const emptyProfile: UserProfile = {
  first_name: "",
  last_name: "",
  birth_date: "",
  locality: "",
  car_model: "",
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setLoading(false);
      return;
    }

    let active = true;
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
        setLoading(false);
      }
    });

    void client.auth
      .getSession()
      .then(({ data: sessionData }) => {
        if (active) {
          setSession(sessionData.session);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setSession(null);
          setLoading(false);
        }
      });

    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") {
          void client.auth.startAutoRefresh();
        } else {
          void client.auth.stopAutoRefresh();
        }
      },
    );

    return () => {
      active = false;
      data.subscription.unsubscribe();
      appStateSubscription.remove();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isPhoneAuthConfigured,
      emailConfigured: isSupabaseConfigured,
      loading,
      session,
      requestPhoneCode: async (phone, mode) => {
        if (!supabase) {
          throw new Error("La autenticación todavía no está configurada.");
        }
        if (!supabaseTestPhone || phone !== supabaseTestPhone) {
          throw new Error(
            "Solo está habilitado el teléfono de prueba configurado.",
          );
        }

        const { error } = await supabase.auth.signInWithOtp({
          phone,
          options: { shouldCreateUser: mode === "sign-up" },
        });

        if (error) {
          throw error;
        }
      },
      verifyPhoneCode: async (phone, code) => {
        if (!supabase) {
          throw new Error("La autenticación todavía no está configurada.");
        }
        if (!supabaseTestPhone || phone !== supabaseTestPhone) {
          throw new Error(
            "Solo está habilitado el teléfono de prueba configurado.",
          );
        }

        const { error } = await supabase.auth.verifyOtp({
          phone,
          token: code,
          type: "sms",
        });

        if (error) {
          throw error;
        }
      },
      signInWithEmail: async (email, password) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) throw error;
      },
      signUpWithEmail: async (email, password) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) throw error;
      },
      requestEmailLink: async (email, password) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.auth.updateUser({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) throw error;
      },
      verifyEmailCode: async (email, code, type) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim().toLowerCase(),
          token: code,
          type,
        });
        if (error) throw error;
      },
      setPassword: async (password) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
      },
      requestPasswordReset: async (email) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim().toLowerCase(),
        );
        if (error) throw error;
      },
      completePasswordReset: async (email, code, password) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: email.trim().toLowerCase(),
          token: code,
          type: "recovery",
        });
        if (verifyError) throw verifyError;
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
      },
      loadProfile: async () => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { data: userData, error: userError } =
          await supabase.auth.getUser();
        if (userError) throw userError;
        const { data, error } = await supabase
          .from("profiles")
          .select("first_name,last_name,birth_date,locality,car_model")
          .eq("id", userData.user.id)
          .maybeSingle();
        if (error) throw error;
        return {
          ...emptyProfile,
          ...(data ?? {}),
          birth_date: data?.birth_date ?? "",
        } as UserProfile;
      },
      updateProfile: async (profile) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { data: userData, error: userError } =
          await supabase.auth.getUser();
        if (userError) throw userError;
        const { error } = await supabase.from("profiles").upsert({
          id: userData.user.id,
          ...profile,
          birth_date: profile.birth_date || null,
          updated_at: new Date().toISOString(),
        });
        if (error) throw error;
      },
      loadVehicles: async () => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { data, error } = await supabase
          .from("vehicles")
          .select("id,plate,make,model,length_cm,width_cm,height_cm,dimensions_source,is_default,created_at,updated_at")
          .order("is_default", { ascending: false })
          .order("created_at", { ascending: true });
        if (error) throw error;
        return (data ?? []) as Vehicle[];
      },
      createVehicle: async (vehicle) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { data: userData, error: userError } =
          await supabase.auth.getUser();
        if (userError) throw userError;
        const { count, error: countError } = await supabase
          .from("vehicles")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", userData.user.id);
        if (countError) throw countError;
        const { error } = await supabase.from("vehicles").insert({
          owner_id: userData.user.id,
          ...vehicle,
          dimensions_source: vehicle.length_cm || vehicle.width_cm || vehicle.height_cm ? "user_reported" : null,
          is_default: count === 0,
        });
        if (error) throw error;
      },
      updateVehicle: async (id, vehicle) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase
          .from("vehicles")
          .update({ ...vehicle, dimensions_source: vehicle.length_cm || vehicle.width_cm || vehicle.height_cm ? "user_reported" : null, updated_at: new Date().toISOString() })
          .eq("id", id);
        if (error) throw error;
      },
      setDefaultVehicle: async (id) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.rpc("set_default_vehicle", {
          target_vehicle_id: id,
        });
        if (error) throw error;
      },
      deleteVehicle: async (id) => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.rpc("delete_vehicle", {
          target_vehicle_id: id,
        });
        if (error) throw error;
      },
      loadAccountDeletionRequest: async () => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { data, error } = await supabase
          .from("account_deletion_requests")
          .select("id,status,created_at")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        return data as AccountDeletionRequest | null;
      },
      requestAccountDeletion: async () => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { data, error } = await supabase.functions.invoke(
          "account-management",
          { body: { action: "request-deletion" } },
        );
        if (error) throw error;
        return data.request as AccountDeletionRequest;
      },
      suspendAccountAccess: async () => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.functions.invoke(
          "account-management",
          { body: { action: "suspend-access" } },
        );
        if (error) throw error;
      },
      signOutLocally: async () => {
        if (!supabase)
          throw new Error("La autenticación todavía no está configurada.");
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) throw error;
      },
      signOut: async () => {
        if (!supabase) {
          throw new Error("La autenticación todavía no está configurada.");
        }

        const { error } = await supabase.auth.signOut();

        if (error) {
          throw error;
        }
      },
    }),
    [loading, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth debe usarse dentro de AuthProvider.");
  }

  return context;
}

export type { PhoneAuthMode };
