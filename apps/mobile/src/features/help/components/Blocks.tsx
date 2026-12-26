// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { HelpBlock, HelpText } from "@monimata/shared-types";
import { AlertTriangle } from "@untitledui/icons/AlertTriangle";
import { InfoCircle } from "@untitledui/icons/InfoCircle";
import { Lightbulb02 } from "@untitledui/icons/Lightbulb02";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextStyle,
} from "react-native";

import {
  codeFont,
  fonts,
  Icon,
  radius,
  space,
  Text,
  useTheme,
  type IconProps,
  type TextProps,
} from "@/ui";

import { useOpenLink } from "../hooks/useOpenLink";
import { Caption } from "./Caption";
import { Video } from "./Video";

type Of<T extends HelpBlock["type"]> = Extract<HelpBlock, { type: T }>;

/** What an article or an answer says, in the app's own text and colours. */
export function Blocks({
  blocks,
  size = "bodyLarge",
}: {
  blocks: readonly HelpBlock[];
  /** Of its paragraphs: an answer in a row is set smaller than an article. */
  size?: "bodyLarge" | "bodyMedium";
}) {
  return blocks.map((block, i) => (
    <View
      // The same text can come twice, and nothing is ever moved or removed.
      key={i}
      style={i > 0 && { marginTop: spaceAbove(block, blocks[i - 1]!) }}
    >
      <Block block={block} size={size} />
    </View>
  ));
}

/** Items of a list sit together, and a heading nearer what it's about. */
function spaceAbove(block: HelpBlock, before: HelpBlock): number {
  if (block.type === "text") {
    if (block.style === "h2") return space[8];
    if (block.style === "h3" || block.style === "h4") return space[6];
    if (block.marker && before.type === "text" && before.marker) {
      return space[2];
    }
  }
  if (before.type === "text" && before.style.startsWith("h")) {
    return block.type === "text" ? space[2] : space[3];
  }
  return block.type === "text" ? space[4] : space[5];
}

function Block({
  block,
  size,
}: {
  block: HelpBlock;
  size: "bodyLarge" | "bodyMedium";
}) {
  switch (block.type) {
    case "text":
      return <Words block={block} size={size} />;
    case "image":
      return <Picture block={block} />;
    case "callout":
      return <Callout block={block} />;
    case "code":
      return <Code block={block} />;
    case "video":
      return <Video youtubeId={block.youtube_id} caption={block.caption} />;
  }
}

const HEADINGS = {
  h2: "titleLargeEmphasized",
  h3: "titleMediumEmphasized",
  h4: "titleSmallEmphasized",
} as const satisfies Record<string, TextProps["variant"]>;

function Words({
  block,
  size,
}: {
  block: HelpText;
  size: "bodyLarge" | "bodyMedium";
}) {
  const { colors } = useTheme();
  const { style, marker, level } = block;
  if (style === "h2" || style === "h3" || style === "h4") {
    return (
      <Text variant={HEADINGS[style]} accessibilityRole="header">
        <Spans block={block} variant={HEADINGS[style]} tone="primary" />
      </Text>
    );
  }
  const tone = style === "quote" ? "secondary" : "primary";
  const text = (
    <Text variant={size} tone={tone} style={styles.flex}>
      <Spans block={block} variant={size} tone={tone} />
    </Text>
  );
  if (style === "quote") {
    return (
      <View style={[styles.quote, { borderColor: colors.border.selected }]}>
        {text}
      </View>
    );
  }
  if (!marker) return text;
  return (
    <View style={[styles.item, { marginStart: (level - 1) * space[6] }]}>
      <Text variant={size} tone="secondary" style={styles.marker}>
        {marker}
      </Text>
      {text}
    </View>
  );
}

type Look = { variant: TextProps["variant"]; tone: TextProps["tone"] };

/** The runs of a paragraph. Only one that looks different needs its own Text. */
function Spans({ block, ...look }: { block: HelpText } & Look) {
  return block.spans.map((span, i) =>
    span.href !== null ? (
      <Link key={i} span={span} href={span.href} {...look} />
    ) : span.bold ||
      span.italic ||
      span.underline ||
      span.strike ||
      span.code ? (
      <Text key={i} {...look} style={lookOf(span)}>
        {span.text}
      </Text>
    ) : (
      span.text
    ),
  );
}

type Span = HelpText["spans"][number];

function Link({ span, href, variant }: { span: Span; href: string } & Look) {
  const open = useOpenLink();
  return (
    <Text
      variant={variant}
      tone="brand"
      accessibilityRole="link"
      onPress={() => open(href)}
      style={lookOf(span)}
    >
      {span.text}
    </Text>
  );
}

function lookOf(span: Span): TextStyle {
  const underlined = span.underline || span.href !== null;
  return {
    ...(span.bold && { fontFamily: fonts.bold }),
    ...(span.italic && { fontStyle: "italic" }),
    ...(span.code && { fontFamily: codeFont }),
    textDecorationLine:
      underlined && span.strike
        ? "underline line-through"
        : underlined
          ? "underline"
          : span.strike
            ? "line-through"
            : "none",
  };
}

/** As wide as the page. Tapping one opens it, to look closer. */
function Picture({ block }: { block: Of<"image"> }) {
  const { colors } = useTheme();
  return (
    <View style={styles.figure}>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={block.alt ?? block.caption ?? "Picture"}
        accessibilityHint="Opens it larger"
        onPress={() => void WebBrowser.openBrowserAsync(block.url)}
      >
        <Image
          source={block.url}
          contentFit="cover"
          transition={150}
          style={[
            styles.picture,
            {
              aspectRatio: block.width / block.height,
              backgroundColor: colors.background.container,
            },
          ]}
        />
      </Pressable>
      {block.caption ? <Caption>{block.caption}</Caption> : null}
    </View>
  );
}

const CALLOUTS: Record<
  Of<"callout">["tone"],
  { icon: IconProps["icon"]; tone: "secondary" | "brand" | "warning" }
> = {
  info: { icon: InfoCircle, tone: "secondary" },
  note: { icon: InfoCircle, tone: "secondary" },
  tip: { icon: Lightbulb02, tone: "brand" },
  warning: { icon: AlertTriangle, tone: "warning" },
};

function Callout({ block }: { block: Of<"callout"> }) {
  const { colors } = useTheme();
  const { icon, tone } = CALLOUTS[block.tone];
  const fill = {
    secondary: colors.background.container,
    brand: colors.background.brandTint,
    warning: colors.status.warningTint,
  }[tone];
  return (
    <View accessible style={[styles.callout, { backgroundColor: fill }]}>
      <Icon icon={icon} size="md" tone={tone} />
      <Text style={styles.flex}>{block.text}</Text>
    </View>
  );
}

/** Long lines scroll sideways, since wrapping would change what they say. */
function Code({ block }: { block: Of<"code"> }) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      style={[styles.code, { backgroundColor: colors.background.container }]}
      contentContainerStyle={styles.codeText}
    >
      <Text selectable style={{ fontFamily: codeFont }}>
        {block.code}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  item: { flexDirection: "row", gap: space[2] },
  marker: { minWidth: space[5] },
  quote: { borderStartWidth: 3, paddingStart: space[4] },
  figure: { gap: space[2] },
  picture: { width: "100%", borderRadius: radius.lg },
  callout: {
    flexDirection: "row",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.lg,
  },
  code: { borderRadius: radius.lg },
  codeText: { padding: space[4] },
});
