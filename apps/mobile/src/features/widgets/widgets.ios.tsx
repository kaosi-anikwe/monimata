// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The widgets on an iPhone. Their layout runs by itself, without the app: it
 * can use only Expo UI's components, what it's given, and what's written
 * inside it.
 */
import {
  HStack,
  Image,
  Link,
  ProgressView,
  Spacer,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  clipShape,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
  lineLimit,
  padding,
  tint,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import { starting } from "./starting";
import type { WidgetName, WidgetProps, WidgetRow } from "./types";

function Layout(props: WidgetProps, environment: WidgetEnvironment) {
  "widget";
  const colors = props.colors[environment.colorScheme ?? "light"];
  // The plan's days and months are Lagos's, an hour ahead of UTC all year.
  const dayAt = (time: number) =>
    new Date(time + 3_600_000).toISOString().slice(0, 10);
  const now = environment.date ? environment.date.getTime() : Date.now();
  const today = dayAt(now);
  const yesterday = dayAt(now - 86_400_000);
  const over = props.month !== undefined && props.month !== today.slice(0, 7);
  const { title, url, actions } = props;
  const headline = over ? undefined : props.headline;
  const line = over ? "It's a new month. Open MoniMata to see it." : props.line;
  // Widgets don't scroll on an iPhone: as many as fit.
  const large = environment.widgetFamily === "systemLarge";
  const room = large ? 8 : headline ? 2 : 4;
  const rows = over ? undefined : props.rows?.slice(0, room);
  // Older than yesterday, it may have ended since.
  const streak =
    props.streak && props.streak.day >= yesterday ? props.streak : undefined;
  const lit = streak?.lit === true && streak.day === today;

  const row = (item: WidgetRow) => (
    <Link key={item.id} destination={item.url}>
      <VStack alignment="leading" spacing={4}>
        <HStack spacing={8}>
          <Text
            modifiers={[
              font({ textStyle: "body" }),
              foregroundStyle(colors.primary),
              lineLimit(1),
            ]}
          >
            {item.name}
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ textStyle: "subheadline" }),
              foregroundStyle(
                item.tone === "primary" ? colors.secondary : colors[item.tone],
              ),
              lineLimit(1),
              layoutPriority(1),
            ]}
          >
            {item.amount}
          </Text>
        </HStack>
        {item.bar ? (
          <ProgressView
            value={item.bar.share}
            modifiers={[
              tint(
                item.bar.color === "warning" ? colors.warningBar : colors.lime,
              ),
            ]}
          />
        ) : null}
      </VStack>
    </Link>
  );

  if (actions) {
    return (
      <VStack
        spacing={8}
        modifiers={[
          containerBackground(colors.background, "widget"),
          widgetURL(url),
        ]}
      >
        {actions.map((action, index) => (
          <Link key={action.icon} destination={action.url}>
            <HStack
              spacing={8}
              modifiers={[
                frame({ maxWidth: Infinity, maxHeight: Infinity }),
                background(index === 0 ? colors.lime : colors.track),
                clipShape("capsule"),
                accessibilityLabel(action.label),
              ]}
            >
              <Image
                systemName={action.icon === "plus" ? "plus" : "doc.text"}
                size={16}
                color={index === 0 ? colors.onLime : colors.primary}
              />
              <Text
                modifiers={[
                  font({ textStyle: "subheadline", weight: "semibold" }),
                  foregroundStyle(index === 0 ? colors.onLime : colors.primary),
                  lineLimit(1),
                ]}
              >
                {action.label}
              </Text>
            </HStack>
          </Link>
        ))}
      </VStack>
    );
  }

  return (
    <VStack
      alignment="leading"
      spacing={rows ? (headline ? 6 : 12) : 4}
      modifiers={[
        frame({
          maxWidth: Infinity,
          maxHeight: Infinity,
          alignment: rows ? "topLeading" : "leading",
        }),
        containerBackground(colors.background, "widget"),
        widgetURL(url),
      ]}
    >
      <Text
        modifiers={[
          font({ textStyle: "subheadline" }),
          foregroundStyle(colors.secondary),
          lineLimit(1),
        ]}
      >
        {title}
      </Text>
      {headline ? (
        <Text
          modifiers={[
            font({ textStyle: "title2", weight: "bold" }),
            padding({ bottom: rows ? 8 : 0 }),
            foregroundStyle(colors[headline.tone]),
            lineLimit(1),
          ]}
        >
          {headline.text}
        </Text>
      ) : null}
      {line ? (
        <Text
          modifiers={[
            font({ textStyle: "subheadline" }),
            foregroundStyle(headline ? colors.secondary : colors.primary),
            lineLimit(4),
          ]}
        >
          {line}
        </Text>
      ) : null}
      {streak ? (
        <HStack spacing={4} modifiers={[padding({ top: 4 })]}>
          <Image
            systemName="flame.fill"
            size={14}
            color={lit ? colors.flame : colors.unlit}
          />
          <Text
            modifiers={[
              font({ textStyle: "subheadline" }),
              foregroundStyle(colors.primary),
              lineLimit(1),
            ]}
          >
            {streak.text}
          </Text>
        </HStack>
      ) : null}
      {rows ? rows.map(row) : null}
    </VStack>
  );
}

const make = (name: WidgetName) => createWidget(name, Layout, starting(name));

const widgets = {
  ToReview: make("ToReview"),
  Available: make("Available"),
  TopPriorities: make("TopPriorities"),
  QuickCapture: make("QuickCapture"),
  EverydaySpendings: make("EverydaySpendings"),
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** With the next midnights in Lagos, so that the phone draws each again when a
 * new day, and in time a new month, begins. */
export function draw(name: WidgetName, props: WidgetProps): void {
  const now = Date.now();
  const midnight = (Math.floor((now + HOUR) / DAY) + 1) * DAY - HOUR;
  const days = [0, 1, ...(props.month ? [daysLeft(now + HOUR)] : [])];
  widgets[name].updateTimeline(
    [
      { date: new Date(now), props },
      ...[...new Set(days)].map((day) => ({
        date: new Date(midnight + day * DAY),
        props,
      })),
    ].sort((a, b) => a.date.getTime() - b.date.getTime()),
  );
}

/** Whole days between the coming midnight and the next month. */
function daysLeft(clock: number): number {
  const today = new Date(clock);
  const next = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1);
  return Math.floor((next - clock) / DAY);
}
