import type { ReactNode } from "react";

export type CoverProps = {
  /** Shown while true. It neither fades in nor out: what's under it is hidden at once. */
  visible: boolean;
  children?: ReactNode;
  testID?: string;
};
