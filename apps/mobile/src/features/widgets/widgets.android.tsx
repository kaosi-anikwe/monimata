// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The widgets on Android. Their layout runs by itself, without the app: it can
 * use only Expo UI's components, what it's given, and what's written inside
 * it. Android draws text in the phone's own font, on Material 3's type scale
 * (docs/typography.md), which has only two weights here.
 */
import {
  Box,
  Column,
  Image,
  LazyColumn,
  LinearProgressIndicator,
  Row,
  Spacer,
  Text,
} from "@expo/ui/jetpack-compose";
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  openURL,
  padding,
  size,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import { starting } from "./starting";
import type { WidgetName, WidgetProps, WidgetRow } from "./types";

function Layout(props: WidgetProps, environment: WidgetEnvironment) {
  "widget";
  const colors = props.colors[environment.colorScheme ?? "light"];
  // The plan's days and months are Lagos's, an hour ahead of UTC all year.
  const dayAt = (time: number) =>
    new Date(time + 3_600_000).toISOString().slice(0, 10);
  const today = dayAt(Date.now());
  const yesterday = dayAt(Date.now() - 86_400_000);
  const over = props.month !== undefined && props.month !== today.slice(0, 7);
  const { title, url, actions } = props;
  const headline = over ? undefined : props.headline;
  const rows = over ? undefined : props.rows;
  const line = over ? "It's a new month. Open MoniMata to see it." : props.line;
  // Older than yesterday, it may have ended since.
  const streak =
    props.streak && props.streak.day >= yesterday ? props.streak : undefined;
  const lit = streak?.lit === true && streak.day === today;

  // The figure it's about: a count has room to be larger than an amount.
  const figure =
    !rows && (headline?.text.length ?? 0) < 5
      ? "displaySmall"
      : "headlineSmall";

  const row = (item: WidgetRow) => (
    <Column
      key={item.id}
      modifiers={[fillMaxWidth(), openURL(item.url), padding(0, 6, 0, 6)]}
    >
      <Box modifiers={[fillMaxWidth()]} contentAlignment="centerEnd">
        {/* A row can't share out its width here, so the name leaves the amount
            room by its length, and a long one is cut short. */}
        <Text
          color={colors.primary}
          style={{ typography: "bodyLarge" }}
          maxLines={1}
          modifiers={[
            fillMaxWidth(),
            padding(
              0,
              0,
              item.amount.length * 8 * (props.textScale ?? 1) + 8,
              0,
            ),
          ]}
        >
          {item.name}
        </Text>
        <Text
          color={item.tone === "primary" ? colors.secondary : colors[item.tone]}
          style={{ typography: "bodyMedium" }}
          maxLines={1}
        >
          {item.amount}
        </Text>
      </Box>
      {item.bar ? <Spacer modifiers={[height(6)]} /> : null}
      {item.bar ? (
        <LinearProgressIndicator
          progress={item.bar.share}
          color={item.bar.color === "warning" ? colors.warningBar : colors.lime}
          trackColor={colors.track}
          modifiers={[fillMaxWidth(), height(6)]}
        />
      ) : null}
    </Column>
  );

  if (actions) {
    return (
      <Row
        verticalAlignment="center"
        horizontalAlignment="center"
        modifiers={[
          fillMaxSize(),
          background(colors.background),
          cornerRadius(24),
          padding(12, 8, 12, 8),
        ]}
      >
        {actions.map((action, index) => (
          <Row key={action.icon} verticalAlignment="center">
            {index > 0 ? <Spacer modifiers={[width(8)]} /> : null}
            <Row
              verticalAlignment="center"
              modifiers={[
                height(48),
                background(index === 0 ? colors.lime : colors.track),
                cornerRadius(24),
                openURL(action.url),
                padding(16, 0, 16, 0),
              ]}
            >
              <Image
                source={{ uri: `widget_${action.icon}` }}
                tint={index === 0 ? colors.onLime : colors.primary}
                contentDescription={null}
                modifiers={[size(20, 20)]}
              />
              <Spacer modifiers={[width(8)]} />
              <Text
                color={index === 0 ? colors.onLime : colors.primary}
                style={{ typography: "labelLarge", fontWeight: "bold" }}
                maxLines={1}
              >
                {action.label}
              </Text>
            </Row>
          </Row>
        ))}
      </Row>
    );
  }

  return (
    <Column
      verticalAlignment={rows ? "top" : "center"}
      modifiers={[
        fillMaxSize(),
        background(colors.background),
        cornerRadius(24),
        openURL(url),
        rows ? padding(16, 16, 16, 4) : padding(16, 8, 16, 8),
      ]}
    >
      <Text
        color={colors.secondary}
        style={{ typography: "bodyMedium" }}
        maxLines={1}
      >
        {title}
      </Text>
      {headline ? (
        <Text
          color={colors[headline.tone]}
          style={{ typography: figure, fontWeight: "bold" }}
          maxLines={1}
        >
          {headline.text}
        </Text>
      ) : null}
      {line ? (
        <Text
          color={headline ? colors.secondary : colors.primary}
          style={{ typography: "bodyMedium" }}
          maxLines={3}
        >
          {line}
        </Text>
      ) : null}
      {streak ? (
        <Row verticalAlignment="center" modifiers={[padding(0, 8, 0, 0)]}>
          <Image
            source={{ uri: "widget_flame" }}
            tint={lit ? colors.flame : colors.unlit}
            contentDescription={null}
            modifiers={[size(18, 18)]}
          />
          <Spacer modifiers={[width(4)]} />
          <Text
            color={colors.primary}
            style={{ typography: "bodyMedium" }}
            maxLines={1}
          >
            {streak.text}
          </Text>
        </Row>
      ) : null}
      {rows ? (
        <LazyColumn
          modifiers={[fillMaxSize(), padding(0, headline ? 12 : 4, 0, 0)]}
        >
          {rows.map(row)}
        </LazyColumn>
      ) : null}
    </Column>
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

/** Android draws them again every hour (`plugins/withWidgetResources`), which
 * is when they notice a new day. */
export function draw(name: WidgetName, props: WidgetProps): void {
  widgets[name].updateSnapshot(props);
}
