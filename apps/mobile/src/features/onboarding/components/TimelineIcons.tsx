// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The paywall timeline's solid icons (Figma 75:1809, 75:1812, 75:1815):
 * Figma's own shapes, drawn in the timeline's icon colour.
 */
import Svg, { Path } from "react-native-svg";

type IconProps = { color: string; size?: number };

export function UnlockIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Path
        d="M11.25 8.33333H4.58333C3.43274 8.33333 2.5 9.26607 2.5 10.4167V15.4167C2.5 16.5673 3.43274 17.5 4.58333 17.5H11.25C12.4006 17.5 13.3333 16.5673 13.3333 15.4167V10.4167C13.3333 9.26607 12.4006 8.33333 11.25 8.33333Z"
        fill={color}
      />
      <Path
        d="M10.8333 8.33333V6.25C10.8333 4.16667 12.3333 2.66667 14.1667 2.66667C16 2.66667 17.5 4.16667 17.5 6.25V8.33333"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function BellIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Path
        d="M10 2.08333C7 2.08333 5 4.41667 5 7.33333V10.4167L3.5 13.3333C3.16667 14 3.66667 14.6667 4.33333 14.6667H15.6667C16.3333 14.6667 16.8333 14 16.5 13.3333L15 10.4167V7.33333C15 4.41667 13 2.08333 10 2.08333Z"
        fill={color}
      />
      <Path
        d="M7.83333 16C8.16667 17.25 9 18 10 18C11 18 11.8333 17.25 12.1667 16H7.83333Z"
        fill={color}
      />
    </Svg>
  );
}

export function StarIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <Path
        d="M10 1.66667L12.4167 7.16667L18.3333 7.75L13.9167 11.75L15.1667 17.6667L10 14.5833L4.83333 17.6667L6.08333 11.75L1.66667 7.75L7.58333 7.16667L10 1.66667Z"
        fill={color}
      />
    </Svg>
  );
}
