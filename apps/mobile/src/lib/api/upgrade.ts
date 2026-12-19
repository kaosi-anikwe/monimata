import { create } from "zustand";

/**
 * Set when the API answers 426: this app version is below its minimum.
 * The app shows an update screen once one exists.
 */
export const useUpgradeRequired = create<{ required: boolean }>(() => ({
  required: false,
}));

export function markUpgradeRequired(): void {
  useUpgradeRequired.setState({ required: true });
}
