import type {
  Account,
  BudgetCategory,
  BudgetResponse,
  Nudge,
} from "@monimata/shared-types";
import { AlertCircle } from "@untitledui/icons/AlertCircle";
import { BellOff01 } from "@untitledui/icons/BellOff01";
import { ClockSnooze } from "@untitledui/icons/ClockSnooze";
import { Edit03 } from "@untitledui/icons/Edit03";
import { Home03 } from "@untitledui/icons/Home03";
import { Plus } from "@untitledui/icons/Plus";
import { Target04 } from "@untitledui/icons/Target04";
import { Zap } from "@untitledui/icons/Zap";
import { Fragment, useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { NudgeRow } from "@/features/nudges";
import { useAmountsHidden } from "@/lib/preferences/amounts";
import { spokenMoney } from "@/lib/money/format";
import {
  LIST_GAP,
  positionOf,
  Amount,
  Button,
  Card,
  Divider,
  Emoji,
  IconTile,
  ListGroup,
  ListRow,
  SegmentGauge,
  Text,
  radius,
  sizes,
  space,
  useTheme,
} from "@/ui";

import { attentionOf } from "../attention";
import type { CategoryView } from "../store";
import { CategoryRow } from "./CategoryRow";

type Props = {
  budget: BudgetResponse;
  /** Accounts whose forwarded alerts have stopped arriving. */
  quiet: Account[];
  onOpenAccount: (accountId: string) => void;
  /** The member's Top Priorities, in the Plan's order; undefined while loading. */
  priorityIds: readonly string[] | undefined;
  /** Unread Nudges about the plan's categories. */
  nudges: readonly Nudge[];
  currency: string;
  month: string;
  view: CategoryView;
  onOpenCategory: (categoryId: string) => void;
  onEditPriorities: () => void;
  /** A category's id, or null for Ready to Assign below zero. */
  onCover: (categoryId: string | null) => void;
  onAssign: () => void;
  onShowSnoozed: () => void;
  onOpenNudge: (nudge: Nudge) => void;
};

/**
 * Spotlight (Figma 74:20213): the member's Top Priorities, what needs
 * attention, and where the month's money is going (Everyday Spendings).
 */
export function SpotlightView({
  budget,
  quiet,
  onOpenAccount,
  priorityIds,
  nudges,
  currency,
  month,
  view,
  onOpenCategory,
  onEditPriorities,
  onCover,
  onAssign,
  onShowSnoozed,
  onOpenNudge,
}: Props) {
  const shown = useMemo(
    () =>
      budget.groups
        .filter((g) => !g.is_hidden)
        .flatMap((g) => g.categories.filter((c) => !c.is_hidden)),
    [budget.groups],
  );
  const byId = useMemo(
    () => new Map(shown.map((c) => [c.id, c] as const)),
    [shown],
  );
  const priorities = (priorityIds ?? []).flatMap((id) => {
    const category = byId.get(id);
    return category ? [category] : [];
  });
  const { overAssigned, overspent, underfunded, needed, snoozed } = useMemo(
    () => attentionOf(budget),
    [budget],
  );
  const everyday = (budget.everyday?.category_ids ?? []).flatMap((id) => {
    const category = byId.get(id);
    return category ? [category] : [];
  });

  return (
    <View style={styles.stack} testID="spotlight">
      {priorityIds === undefined ? null : priorities.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.heading}>
            <Text
              variant="titleMedium"
              accessibilityRole="header"
              style={styles.flex}
            >
              Top priorities
            </Text>
            <Button
              label="Edit"
              icon={Edit03}
              size="sm"
              variant="secondary"
              accessibilityLabel="Edit Top priorities"
              onPress={onEditPriorities}
              testID="priorities-edit"
            />
          </View>
          <Card style={styles.card}>
            {priorities.map((category, index) => (
              <Fragment key={category.id}>
                {index > 0 && <Divider />}
                <CategoryRow
                  category={category}
                  currency={currency}
                  month={month}
                  view={view}
                  onPress={() => onOpenCategory(category.id)}
                />
              </Fragment>
            ))}
          </Card>
        </View>
      ) : (
        <PrioritiesPrompt onAdd={onEditPriorities} />
      )}

      <View style={styles.section}>
        <Text variant="titleMedium" accessibilityRole="header">
          Needs attention
        </Text>
        {(overAssigned > 0 ? 1 : 0) +
          overspent.length +
          quiet.length +
          underfunded.length +
          snoozed.length +
          nudges.length >
        0 ? (
          <ListGroup>
            {overAssigned > 0 ? (
              <ListRow
                leading={<IconTile icon={AlertCircle} />}
                title="Assigned more than you have"
                subtitle={
                  <Text variant="bodyMedium" tone="secondary">
                    Take{" "}
                    <Amount
                      amount={overAssigned}
                      currency={currency}
                      variant="bodyMedium"
                      tone="secondary"
                    />{" "}
                    back from categories
                  </Text>
                }
                accessory="chevron"
                onPress={() => onCover(null)}
                testID="attention-over-assigned"
              />
            ) : null}
            {overspent.map((category) => (
              <ListRow
                key={category.id}
                leading={<IconTile icon={AlertCircle} />}
                title={`${category.name} is overspent`}
                subtitle={
                  <Text variant="bodyMedium" tone="secondary">
                    Cover{" "}
                    <Amount
                      amount={-category.available}
                      currency={currency}
                      variant="bodyMedium"
                      tone="secondary"
                    />{" "}
                    from another category
                  </Text>
                }
                accessory="chevron"
                onPress={() => onCover(category.id)}
                testID={`attention-overspent-${category.id}`}
              />
            ))}
            {quiet.map((account) => (
              <ListRow
                key={account.id}
                leading={<IconTile icon={BellOff01} />}
                title="Bank alerts have gone quiet"
                subtitle={`${account.name} · No alerts for ${account.alerts?.quiet_days ?? 0} days`}
                accessory="chevron"
                onPress={() => onOpenAccount(account.id)}
                testID={`attention-quiet-${account.id}`}
              />
            ))}
            {underfunded.length > 0 ? (
              <ListRow
                leading={<IconTile icon={Target04} />}
                title={`${underfunded.length} ${underfunded.length === 1 ? "target" : "targets"} underfunded`}
                subtitle={
                  <Text variant="bodyMedium" tone="secondary">
                    <Amount
                      amount={needed}
                      currency={currency}
                      variant="bodyMedium"
                      tone="secondary"
                    />{" "}
                    needed this month
                  </Text>
                }
                accessory="chevron"
                onPress={onAssign}
                testID="attention-underfunded"
              />
            ) : null}
            {snoozed.length > 0 ? (
              <ListRow
                leading={<IconTile icon={ClockSnooze} />}
                title={`${snoozed.length} snoozed ${snoozed.length === 1 ? "target" : "targets"}`}
                subtitle={snoozed.map((c) => c.name).join(", ")}
                accessory="chevron"
                onPress={onShowSnoozed}
                testID="attention-snoozed"
              />
            ) : null}
          </ListGroup>
        ) : (
          <Text tone="secondary" testID="attention-none">
            Nothing needs you right now.
          </Text>
        )}
        {nudges.length > 0 ? (
          <View style={styles.nudges}>
            {nudges.map((nudge, i, all) => (
              <NudgeRow
                key={nudge.id}
                nudge={nudge}
                position={positionOf(i, all.length)}
                onPress={() => onOpenNudge(nudge)}
              />
            ))}
          </View>
        ) : null}
      </View>

      {everyday && everyday.length > 0 ? (
        <EverydaySpendings
          categories={everyday}
          available={budget.everyday?.available ?? 0}
          currency={currency}
          onOpenCategory={onOpenCategory}
        />
      ) : null}
    </View>
  );
}

function PrioritiesPrompt({ onAdd }: { onAdd: () => void }) {
  const { colors } = useTheme();
  return (
    <Card padded style={styles.prompt} testID="priorities-empty">
      <View style={styles.promptIcons}>
        <IconTile icon={Home03} />
        <IconTile
          icon={Target04}
          style={{ backgroundColor: colors.accent.lime }}
        />
        <IconTile icon={Zap} />
      </View>
      <Text
        variant="titleMedium"
        accessibilityRole="header"
        style={styles.center}
      >
        What matters most this month?
      </Text>
      <Text tone="secondary" style={styles.center}>
        Pick the categories you never want to miss. They show here first.
      </Text>
      <Button
        label="Add priorities"
        icon={Plus}
        size="sm"
        onPress={onAdd}
        testID="priorities-add"
      />
    </Card>
  );
}

/** The month's most-spent categories: a gauge of their shares and a bar each. */
function EverydaySpendings({
  categories,
  available,
  currency,
  onOpenCategory,
}: {
  categories: readonly BudgetCategory[];
  available: number;
  currency: string;
  onOpenCategory: (categoryId: string) => void;
}) {
  const { colors } = useTheme();
  const hidden = useAmountsHidden((state) => state.hidden);
  const series = colors.chart.series;
  const colorOf = (category: BudgetCategory, index: number) =>
    category.available < 0
      ? colors.status.warningFill
      : (series[index % series.length] ?? colors.accent.lime);
  const spoken = hidden ? "amount hidden" : spokenMoney(available, currency);

  return (
    <View style={styles.section}>
      <Text variant="titleMedium" accessibilityRole="header">
        Everyday Spendings
      </Text>
      <Card padded style={styles.everyday} testID="everyday">
        <SegmentGauge
          segments={categories.map((c, i) => ({
            value: Math.max(0, -c.activity),
            color: colorOf(c, i),
          }))}
          accessibilityLabel={`Everyday Spendings: ${categories.map((c) => c.name).join(", ")}. Available ${spoken}`}
        >
          <Text variant="bodySmall" tone="secondary">
            Available
          </Text>
          <Amount
            amount={available}
            currency={currency}
            variant="titleLarge"
            tone={available < 0 ? "danger" : "primary"}
          />
        </SegmentGauge>
        {categories.map((category, index) => (
          <SpendingBar
            key={category.id}
            category={category}
            color={colorOf(category, index)}
            currency={currency}
            onPress={() => onOpenCategory(category.id)}
          />
        ))}
      </Card>
    </View>
  );
}

function SpendingBar({
  category,
  color,
  currency,
  onPress,
}: {
  category: BudgetCategory;
  color: string;
  currency: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const spent = Math.max(0, -category.activity);
  const funded =
    category.progress.spent +
    category.progress.available +
    category.progress.overspent;
  const share = funded > 0 ? Math.min(1, spent / funded) : 1;
  const over = category.available < 0;
  return (
    <ListRow
      leading={<Emoji emoji={category.emoji ?? "•"} box={sizes.iconTile} />}
      title={category.name}
      trailing={
        over ? (
          <Text variant="bodySmall" tone="warning">
            <Amount
              amount={-category.available}
              currency={currency}
              variant="bodySmall"
              tone="warning"
            />{" "}
            overspent
          </Text>
        ) : (
          <Text variant="bodySmall" tone="secondary">
            <Amount
              amount={spent}
              currency={currency}
              variant="bodySmall"
              tone="secondary"
            />{" "}
            /{" "}
            <Amount
              amount={funded}
              currency={currency}
              variant="bodySmall"
              tone="secondary"
            />
          </Text>
        )
      }
      subtitle={
        <View
          style={[styles.track, { backgroundColor: colors.background.track }]}
        >
          <View
            style={[
              styles.fill,
              { width: `${share * 100}%`, backgroundColor: color },
            ]}
          />
        </View>
      }
      onPress={onPress}
      testID={`everyday-${category.id}`}
    />
  );
}

const styles = StyleSheet.create({
  nudges: { gap: LIST_GAP },
  stack: { gap: space[6] },
  section: { gap: space[3] },
  heading: { flexDirection: "row", alignItems: "center", gap: space[3] },
  flex: { flex: 1 },
  card: { paddingVertical: space[1] },
  prompt: { alignItems: "center", gap: space[3] },
  promptIcons: { flexDirection: "row", gap: space[2] },
  center: { textAlign: "center" },
  everyday: { gap: space[2] },
  track: {
    height: space[2],
    borderRadius: radius.full,
    overflow: "hidden",
    marginTop: space[1.5],
    alignSelf: "stretch",
  },
  fill: { height: "100%", borderRadius: radius.full },
});
