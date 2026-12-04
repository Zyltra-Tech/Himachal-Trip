"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import { Toaster } from "sonner";

type ThemeMode = "light" | "dark";

interface WinterPreferencesContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  snowfallEnabled: boolean;
  setSnowfallEnabled: (enabled: boolean) => void;
  toggleSnowfall: () => void;
}

const WinterPreferencesContext =
  createContext<WinterPreferencesContextValue | null>(null);

export function useWinterPreferences() {
  const ctx = useContext(WinterPreferencesContext);
  if (!ctx) {
    throw new Error(
      "useWinterPreferences must be used within AppProviders"
    );
  }
  return ctx;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [snowfallEnabled, setSnowfallState] = useState<boolean>(true);

  useEffect(() => {
    const savedTheme = localStorage.getItem("himachal-theme");
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches;
    const initialTheme: ThemeMode =
      savedTheme === "dark" || savedTheme === "light"
        ? savedTheme
        : prefersDark
        ? "dark"
        : "light";
    setThemeState(initialTheme);
    document.documentElement.classList.toggle("dark", initialTheme === "dark");

    const savedSnow = localStorage.getItem("himachal-snowfall");
    if (savedSnow === "false") {
      setSnowfallState(false);
    }
  }, []);

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode);
    localStorage.setItem("himachal-theme", mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
  };

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  const setSnowfallEnabled = (enabled: boolean) => {
    setSnowfallState(enabled);
    localStorage.setItem("himachal-snowfall", String(enabled));
  };

  const toggleSnowfall = () => {
    setSnowfallEnabled(!snowfallEnabled);
  };

  return (
    <WinterPreferencesContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme,
        snowfallEnabled,
        setSnowfallEnabled,
        toggleSnowfall,
      }}
    >
      {children}
      <Toaster richColors position="top-right" closeButton />
    </WinterPreferencesContext.Provider>
  );
}
