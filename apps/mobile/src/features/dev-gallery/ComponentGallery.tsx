// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Component sections of /dev/ui-gallery: every src/ui component in each of
 * its states, with design copy from the Figma screens.
 */
import { Bank } from "@untitledui/icons/Bank";
import { Bell01 } from "@untitledui/icons/Bell01";
import { Calendar } from "@untitledui/icons/Calendar";
import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { Clock } from "@untitledui/icons/Clock";
import { Mail01 } from "@untitledui/icons/Mail01";
import { Menu01 } from "@untitledui/icons/Menu01";
import { DotsVertical } from "@untitledui/icons/DotsVertical";
import { PiggyBank01 } from "@untitledui/icons/PiggyBank01";
import { PlayCircle } from "@untitledui/icons/PlayCircle";
import { Plus } from "@untitledui/icons/Plus";
import { ShoppingCart01 } from "@untitledui/icons/ShoppingCart01";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import {
  Amount,
  Avatar,
  AvatarStack,
  AverageKey,
  Badge,
  BarChart,
  ChartKey,
  Button,
  Card,
  Chip,
  ChipGroup,
  ChoiceMenu,
  DateField,
  Emoji,
  Cover,
  DisclosureRow,
  EmptyState,
  Fab,
  FundingBar,
  HideAmounts,
  Icon,
  IconButton,
  IconTile,
  KeyboardScrollView,
  ListGroup,
  LIST_GAP,
  ListItem,
  listItemShape,
  positionOf,
  ListRow,
  Menu,
  OptionRow,
  ProgressBar,
  ProgressRing,
  ReorderList,
  moved,
  OfflineNote,
  SearchField,
  SegmentGauge,
  SegmentedPill,
  SelectField,
  SettingRow,
  Sheet,
  Snackbar,
  SnackbarSlot,
  sizes,
  space,
  SwipeToDismiss,
  Switch,
  Text,
  TextField,
  TimeField,
  useTheme,
} from "@/ui";

export function ComponentGallery({
  Section,
}: {
  Section: (props: { title: string; children: ReactNode }) => ReactNode;
}) {
  return (
    <>
      <Section title="Buttons">
        <Button label="Continue" onPress={() => {}} />
        <Button label="Create account" loading />
        <Button label="Sign in" done />
        <Button label="Continue" disabled />
        <ProviderDemoButton />
        <View style={styles.wrap}>
          <LoadingDemoButton />
          <Button
            size="sm"
            variant="secondary"
            label="Assign"
            icon={Plus}
            onPress={() => {}}
          />
          <Button
            size="xs"
            label="Add Account"
            icon={Plus}
            onPress={() => {}}
          />
          <Button
            size="md"
            variant="secondary"
            label="Edit"
            onPress={() => {}}
          />
        </View>
        <View style={styles.wrap}>
          <BellDemo />
          <IconButton
            icon={DotsVertical}
            accessibilityLabel="More"
            onPress={() => {}}
          />
          <IconButton
            icon={DotsVertical}
            accessibilityLabel="More, disabled"
            disabled
          />
          <Menu
            accessibilityLabel="Menu"
            sections={[
              { items: [{ id: "edit", title: "Edit plan" }] },
              {
                items: [
                  { id: "rings", title: "Rings", checked: true },
                  { id: "bars", title: "Bars", checked: false },
                ],
              },
              { items: [{ id: "delete", title: "Delete", destructive: true }] },
            ]}
            onSelect={() => {}}
          />
        </View>
        <Button label="Delete group" variant="danger" onPress={() => {}} />
      </Section>

      <Section title="Fields">
        <Fields />
      </Section>

      <Section title="Selection">
        <Selection />
      </Section>

      <Section title="Progress">
        <Progress />
      </Section>

      <Section title="Bar chart">
        <Bars />
      </Section>

      <Section title="Amounts and badges">
        <Amount
          amount={12000000}
          currency="NGN"
          variant="headlineLargeEmphasized"
          decimals={false}
        />
        <Amount
          amount={12000000}
          currency="NGN"
          variant="headlineLargeEmphasized"
          hidden
        />
        <HideAmounts />
        <Amount amount={-18450000} currency="NGN" />
        <Amount amount={35000000} currency="NGN" sign="always" tone="signed" />
        <Amount amount={-4200000} currency="NGN" tone="danger" />
        <Amount amount={-6500000} currency="NGN" tone="warning" />
        <View style={styles.wrap}>
          <Badge label="40" tone="positive" />
          <Badge label="Underfunded" tone="warning" />
          <Badge label="Overspent" tone="danger" />
          <Badge label="Snoozed" />
        </View>
      </Section>

      <Section title="Lists">
        <ListGroup
          title="Cash"
          titleAccessory={
            <Text variant="labelLarge" tone="secondary">
              View detail
            </Text>
          }
        >
          <ListRow
            leading={<IconTile icon={Bank} />}
            title="GTBank Current"
            subtitle="3 uncleared"
            trailing={<Amount amount={842300000} currency="NGN" />}
            onPress={() => {}}
          />
          <ListRow
            leading={<IconTile icon={PiggyBank01} />}
            title="Kuda Savings"
            subtitle="Savings"
            trailing={<Amount amount={310000000} currency="NGN" />}
            onPress={() => {}}
          />
          <ListRow
            leading={<IconTile icon="🛒" />}
            title="Shoprite Lekki"
            subtitle="Groceries · Uncleared"
            trailing={<Amount amount={-18450000} currency="NGN" />}
          />
          <ListRow
            title="Plan settings"
            accessory="chevron"
            onPress={() => {}}
          />
          <ListRow
            title="Usage and cost"
            subtitle="Leaves the app"
            accessory="external"
            onPress={() => {}}
          />
          <ListRow
            leading={<IconTile icon={ShoppingCart01} />}
            title="Groceries"
            accessory="check"
            onPress={() => {}}
          />
        </ListGroup>
        <ListGroup title="Plain, as on a sheet" plain>
          <ListRow
            leading={<IconTile icon={Bank} />}
            title="GTBank Current"
            accessory="chevron"
            onPress={() => {}}
          />
          <ListRow
            leading={<IconTile icon={PiggyBank01} />}
            title="Kuda Savings"
            accessory="chevron"
            onPress={() => {}}
          />
        </ListGroup>
      </Section>

      <Section title="Disclosure">
        <ListGroup title="Questions">
          <DisclosureRow title="What is Ready to Assign?">
            <Text tone="secondary">
              Money you have that no category has been given yet.
            </Text>
          </DisclosureRow>
          <DisclosureRow title="How do I cover a category that's overspent, with money from another one?">
            <Text tone="secondary">
              Tap it on the Plan, then choose where the money comes from.
            </Text>
          </DisclosureRow>
        </ListGroup>
      </Section>

      <Section title="Avatars">
        <View style={styles.wrap}>
          <Avatar name="Alex Smith" size="xs" />
          <Avatar name="Alex Smith" size="sm" />
          <Avatar name="Alex Smith" />
          <Avatar name="Adaeze Okafor" size="xl" />
          <Avatar name="Broken Photo" uri="https://invalid.example/photo.png" />
        </View>
        <AvatarStack
          people={[
            { name: "Alex Smith" },
            { name: "Ada Obi" },
            { name: "Bayo Lawal" },
          ]}
        />
        <AvatarStack
          people={[
            { name: "Alex Smith" },
            { name: "Ada Obi" },
            { name: "Bayo Lawal" },
            { name: "Chidi Eze" },
            { name: "Dami Ade" },
          ]}
        />
      </Section>

      <Section title="Empty state">
        <EmptyState
          illustration={<Text variant="headlineLarge">📭</Text>}
          title="Start working with real numbers"
          body="Add spending accounts to fund Ready to Assign"
          action={{ label: "Add account", icon: Plus, onPress: () => {} }}
          secondaryAction={{
            label: "Watch how it works",
            icon: PlayCircle,
            onPress: () => {},
          }}
        />
      </Section>

      <Section title="Offline note">
        <OfflineNote>Offline. These are your last saved figures.</OfflineNote>
      </Section>

      <Section title="Sheet">
        <SheetDemo />
      </Section>

      <Section title="Cover">
        <CoverDemo />
      </Section>

      <Section title="Settings">
        <SettingsDemo />
      </Section>

      <Section title="Swipe to dismiss">
        <SwipeDemo />
      </Section>

      <Section title="Snackbar">
        <SnackbarDemo />
      </Section>

      <Section title="Reorder">
        <ReorderDemo />
      </Section>

      <Section title="Keyboard scroll">
        <View style={{ height: 200 }}>
          <KeyboardScrollView contentContainerStyle={{ gap: space[3] }}>
            {["Rent", "Electricity", "Internet & Data", "Water"].map((row) => (
              <ListRow key={row} title={row} />
            ))}
            <TextField
              label="Any emoji"
              placeholder="Stays above the keyboard"
            />
          </KeyboardScrollView>
        </View>
      </Section>
    </>
  );
}

/** Show a snackbar; its Undo swaps to a Redo, as on the Plan. */
function ReorderDemo() {
  const [bills, setBills] = useState([
    { id: "rent", label: "Rent", emoji: "🏠" },
    { id: "power", label: "Electricity", emoji: "💡" },
    { id: "data", label: "Internet & Data", emoji: "📶" },
  ]);
  return (
    <View style={{ height: 280 }}>
      <ReorderList
        sections={[{ id: "bills", title: "Bills", items: bills }]}
        onMove={(_, from, to) => setBills((items) => moved(items, from, to))}
      />
    </View>
  );
}

function SnackbarDemo() {
  const [shown, setShown] = useState<null | { key: number; undone: boolean }>(
    null,
  );
  return (
    <View style={styles.snackbarStage}>
      <Button
        label="Show snackbar"
        variant="secondary"
        onPress={() => setShown({ key: Date.now(), undone: false })}
      />
      <Fab accessibilityLabel="Add" onPress={() => {}} />
      <SnackbarSlot aboveFab>
        {shown ? (
          <Snackbar
            key={shown.key}
            message={
              shown.undone
                ? "Undone: Assigned ₦20,000.00 to Rent"
                : "Assigned ₦20,000.00 to Rent"
            }
            action={{
              label: shown.undone ? "Redo" : "Undo",
              onPress: () =>
                setShown({ key: Date.now(), undone: !shown.undone }),
            }}
            onHide={() =>
              setShown((now) => (now?.key === shown.key ? null : now))
            }
          />
        ) : null}
      </SnackbarSlot>
    </View>
  );
}

/** Each tap adds an unread (the dot pops in, the bell rings); the fourth clears them. */
function BellDemo() {
  const [unread, setUnread] = useState(0);
  return (
    <IconButton
      icon={Bell01}
      dot={unread > 0}
      ringKey={unread}
      accessibilityLabel={unread ? `Nudges, ${unread} unread` : "Nudges"}
      onPress={() => setUnread((n) => (n >= 3 ? 0 : n + 1))}
    />
  );
}

/** Hides everything for two seconds, sheets and menus included. */
function CoverDemo() {
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    if (!covered) return;
    const timer = setTimeout(() => setCovered(false), 2000);
    return () => clearTimeout(timer);
  }, [covered]);
  return (
    <>
      <Button
        label="Cover the app"
        variant="secondary"
        onPress={() => setCovered(true)}
      />
      <Cover visible={covered}>
        <Text variant="titleLarge">Covered</Text>
      </Cover>
    </>
  );
}

function SettingsDemo() {
  const [on, setOn] = useState(true);
  const [from, setFrom] = useState("22:00");
  const [voice, setVoice] = useState<"pidgin" | "formal">("pidgin");
  return (
    <ListGroup>
      <SettingRow
        title="Nudges"
        description="When your spending, budget or targets need you."
        control={
          <Switch
            value={on}
            onValueChange={setOn}
            accessibilityLabel="Nudges"
          />
        }
      />
      <SettingRow
        title="Bell"
        description="With an icon before it."
        leading={<Icon icon={Bell01} size="md" tone="secondary" />}
        control={
          <Switch value={on} onValueChange={setOn} accessibilityLabel="Bell" />
        }
      />
      <SettingRow
        title="Quiet from"
        control={
          <TimeField
            value={from}
            onChange={setFrom}
            accessibilityLabel="Quiet hours start"
          />
        }
      />
      <SettingRow
        title="Voice"
        inactive={!on}
        control={
          <ChoiceMenu
            value={voice}
            options={[
              { value: "pidgin", label: "Pidgin" },
              { value: "formal", label: "English" },
            ]}
            onChange={setVoice}
            accessibilityLabel="Voice"
          />
        }
      />
    </ListGroup>
  );
}

const SWIPE_ROWS = ["Food don almost finish", "Money don land", "Rent is due"];

/** Swipe a row fully either way; Reset brings them back. */
function SwipeDemo() {
  const [rows, setRows] = useState(SWIPE_ROWS);
  return (
    <View style={{ gap: LIST_GAP }}>
      {rows.map((row, i) => (
        <SwipeToDismiss
          key={row}
          shape={listItemShape(positionOf(i, rows.length))}
          onDismiss={() => setRows((all) => all.filter((r) => r !== row))}
        >
          <ListItem
            icon="🔔"
            position={positionOf(i, rows.length)}
            overline={i === 0 ? "Travel" : undefined}
            title={row}
            supporting="Swipe me away"
            accessibilityLabel={row}
            onPress={() => {}}
          />
        </SwipeToDismiss>
      ))}
      <Button
        size="xs"
        variant="secondary"
        label="Reset"
        onPress={() => setRows(SWIPE_ROWS)}
        style={styles.selfStart}
      />
    </View>
  );
}

/** Loads for 1.5s on press: the label fades under a spinner, width unchanged. */
/** The `provider` size with a `leading` mark, as "Continue with Google" uses. */
function ProviderDemoButton() {
  const { colors } = useTheme();
  return (
    <Button
      label="Continue with email"
      size="provider"
      leading={<Icon icon={Mail01} size="md" color={colors.action.onPrimary} />}
      onPress={() => {}}
    />
  );
}

function LoadingDemoButton() {
  const [loading, setLoading] = useState(false);
  return (
    <Button
      size="sm"
      label="Add account"
      icon={Plus}
      loading={loading}
      onPress={() => {
        setLoading(true);
        setTimeout(() => setLoading(false), 1500);
      }}
    />
  );
}

const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb"];
const monthly = [
  [182, 240, 95, 310, -60, 205, 150, 88],
  [90, 120, 260, 40, 175, 0, 230, 300],
];

/** Tap a bar to choose it. The button gives new values, to check their easing. */
function Bars() {
  const [set, setSet] = useState(0);
  const [selected, setSelected] = useState<string | null>("Feb");
  const values = monthly[set];
  return (
    <>
      <BarChart
        columns={months.map((label, i) => ({
          key: label,
          label,
          sublabel: label === "Jan" ? "2027" : undefined,
          values: [values[i]],
          accessibilityLabel: `${label}, ${values[i]}`,
        }))}
        selected={selected}
        onSelect={setSelected}
        average={values.reduce((sum, value) => sum + value, 0) / values.length}
        formatTick={String}
      />
      <View style={styles.wrap}>
        <AverageKey />
        <Text>Average</Text>
      </View>
      <BarChart
        columns={months.map((label, i) => ({
          key: label,
          label,
          values: [monthly[1][i], Math.abs(values[i])],
          line: monthly[1][i] - Math.abs(values[i]),
          accessibilityLabel: `${label}, ${monthly[1][i]} and ${values[i]}`,
        }))}
        series={["lime", "slate"]}
        selected={null}
        onSelect={() => {}}
        formatTick={String}
      />
      <BarChart
        columns={months.map((label, i) => ({
          key: label,
          label,
          values: [monthly[1][i], -(i % 3) * 40],
          line: monthly[1][i] - (i % 3) * 40,
          accessibilityLabel: `${label}, ${monthly[1][i]}`,
        }))}
        series={["lime", "danger"]}
        stacked
        selected={null}
        onSelect={() => {}}
        formatTick={String}
      />
      <View style={styles.wrap}>
        <ChartKey mark="lime" />
        <Text>In</Text>
        <ChartKey mark="slate" />
        <Text>Out</Text>
        <ChartKey mark="danger" />
        <Text>Overdrawn</Text>
        <ChartKey mark="line" />
        <Text>Net</Text>
      </View>
      <Button
        size="sm"
        variant="secondary"
        label="Change values"
        onPress={() => setSet((s) => (s + 1) % monthly.length)}
      />
    </>
  );
}

/** Each press steps every bar and ring to new values, to check their easing. */
const progressSteps = [0.38, 0.7, 1, 0, 0.12];

function Progress() {
  const { colors } = useTheme();
  const [step, setStep] = useState(0);
  const level = progressSteps[step];
  const at = (offset: number) => Math.min(1, Math.max(0, level + offset));
  return (
    <>
      <ProgressBar
        value={at(-0.13)}
        size="thin"
        tone="lime"
        accessibilityLabel="Questionnaire progress"
      />
      <ProgressBar value={level} accessibilityLabel="Car loan paid off" />
      <ProgressBar
        value={at(0.32)}
        tone="warning"
        accessibilityLabel="Groceries spent"
      />
      <TargetCard />
      <FundingBar
        spent={30}
        available={15}
        size="thin"
        accessibilityLabel="Water, some spent"
      />
      <FundingBar
        spent={0}
        available={20}
        needed={15}
        tone="warning"
        size="thin"
        accessibilityLabel="Electricity, underfunded"
      />
      <FundingBar
        spent={10}
        available={0}
        overspent={4}
        tone="danger"
        size="thin"
        accessibilityLabel="Internet, overspent"
      />
      <View style={styles.wrap}>
        <ProgressRing value={1} accessibilityLabel="Rent, funded">
          <Emoji emoji="🏠" box={sizes.ring.size} />
        </ProgressRing>
        <ProgressRing
          value={at(0.07)}
          tone="warning"
          accessibilityLabel="Food, underfunded"
        >
          <Emoji emoji="🍲" box={sizes.ring.size} />
        </ProgressRing>
        <ProgressRing
          value={at(0.42)}
          tone="danger"
          accessibilityLabel="Transport, overspent"
        >
          <Emoji emoji="🚗" box={sizes.ring.size} />
        </ProgressRing>
        <ProgressRing value={0} accessibilityLabel="Gym, not assigned yet">
          <Emoji emoji="🏋️" box={sizes.ring.size} />
        </ProgressRing>
        <ProgressRing
          value={level}
          size={98}
          strokeWidth={10}
          tone="brand"
          accessibilityLabel="Loan paid"
        >
          <Amount amount={1215500000} currency="NGN" variant="labelSmall" />
        </ProgressRing>
      </View>
      <SegmentGauge
        accessibilityLabel="Everyday Spendings, Available 92,300 naira"
        segments={colors.chart.series.map((color, i) => ({
          color,
          value: i === 0 ? level * 10 : 5 - i,
        }))}
      >
        <Text variant="labelMedium" tone="secondary">
          Available
        </Text>
        <Amount amount={92_300_000} currency="NGN" variant="titleLarge" />
      </SegmentGauge>
      <SegmentGauge accessibilityLabel="Nothing spent yet" segments={[]} />
      <Button
        size="sm"
        variant="secondary"
        label="Change values"
        onPress={() => setStep((s) => (s + 1) % progressSteps.length)}
      />
    </>
  );
}

function Fields() {
  const [email, setEmail] = useState("adaeze@example.com");
  const [password, setPassword] = useState("password1");
  const [search, setSearch] = useState("");
  // Validates as you type, so the error's entrance can be checked.
  const [draft, setDraft] = useState("adaeze@");
  const [neededBy, setNeededBy] = useState<string | null>("2027-03-20");
  return (
    <>
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="new-password"
      />
      <TextField
        label="Email"
        value={draft}
        onChangeText={setDraft}
        keyboardType="email-address"
        autoCapitalize="none"
        error={
          /^\S+@\S+\.\S+$/.test(draft)
            ? undefined
            : "Enter a valid email address"
        }
      />
      <SelectField
        label="Date"
        value="Today, 14 Nov"
        icon={Calendar}
        onPress={() => {}}
      />
      <SelectField
        label="Category"
        placeholder="Choose a category"
        onPress={() => {}}
      />
      <DateField
        label="Needed by"
        value={neededBy}
        onChange={setNeededBy}
        placeholder="End of the month"
        minimumDate={new Date()}
        optional
      />
      <SearchField
        value={search}
        onChangeText={setSearch}
        placeholder="Search payees"
      />
    </>
  );
}

function Selection() {
  const [view, setView] = useState<"categories" | "spotlight">("categories");
  const [flow, setFlow] = useState<"outflow" | "incoming">("outflow");
  const [filter, setFilter] = useState<"all" | "cleared" | "uncleared">("all");
  const [reasons, setReasons] = useState<string[]>(["debt"]);
  const [duration, setDuration] = useState<
    "monthly" | "weekly" | "yearly" | null
  >("monthly");
  const [bills, setBills] = useState<
    ("rent" | "power" | "data" | "transport")[]
  >(["rent"]);
  const [chip, setChip] = useState(true);
  const [fun, setFun] = useState<("eating" | "owambe" | "travel")[]>([
    "owambe",
  ]);
  const [heard, setHeard] = useState(false);

  return (
    <>
      <SegmentedPill
        accessibilityLabel="Plan view"
        options={[
          { value: "categories", label: "Categories" },
          { value: "spotlight", label: "Spotlight" },
        ]}
        value={view}
        onChange={setView}
      />
      <SegmentedPill
        accessibilityLabel="Transaction type"
        options={[
          { value: "outflow", label: "Outflow" },
          { value: "incoming", label: "Incoming" },
        ]}
        value={flow}
        onChange={setFlow}
      />
      <ChipGroup
        accessibilityLabel="Filter transactions"
        options={[
          { value: "all", label: "All", icon: Menu01, count: 12 },
          { value: "cleared", label: "Cleared", icon: CheckCircle, count: 9 },
          { value: "uncleared", label: "Uncleared", icon: Clock, count: 3 },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <ChipGroup
        label="How often?"
        options={[
          { value: "weekly", label: "Weekly" },
          { value: "monthly", label: "Monthly" },
          { value: "yearly", label: "Yearly" },
        ]}
        value={duration}
        onChange={setDuration}
      />
      <ChipGroup
        multiple
        label="Bills"
        options={[
          { value: "rent", label: "Rent", emoji: "🏠" },
          { value: "power", label: "Electricity", emoji: "💡" },
          { value: "data", label: "Data", emoji: "📶" },
          { value: "transport", label: "Transport", emoji: "🚗", count: 3 },
        ]}
        value={bills}
        onChange={setBills}
      />
      <View style={styles.wrap}>
        <Chip
          label="Underfunded"
          count={2}
          selected={chip}
          onPress={() => setChip(!chip)}
        />
        <Chip label="Disabled" selected={false} disabled onPress={() => {}} />
      </View>
      <ChipGroup
        multiple
        appearance="tint"
        accessibilityLabel="Going out & social"
        options={[
          { value: "eating", label: "Eating out", emoji: "🍲" },
          { value: "owambe", label: "Owambe & events", emoji: "🎊" },
          { value: "travel", label: "Travel", emoji: "✈️" },
        ]}
        value={fun}
        onChange={setFun}
      />
      <OptionRow
        role="radio"
        label="Refill up to ₦250,000"
        description="Top up only what was spent"
        leading={<Icon icon={PiggyBank01} size="md" tone="secondary" />}
        selected={!heard}
        onPress={() => setHeard(!heard)}
      />
      <OptionRow
        role="radio"
        label="A friend's email"
        leading={<Icon icon={Mail01} size="md" tone="secondary" />}
        selected={heard}
        onPress={() => setHeard(!heard)}
      />
      {[
        { value: "debt", label: "Pay off debt", emoji: "💳" },
        { value: "save", label: "Save for something big", emoji: "🎯" },
        {
          value: "paycheck",
          label: "Stop living paycheck to paycheck",
          emoji: "💸",
        },
      ].map((o) => (
        <OptionRow
          key={o.value}
          label={o.label}
          emoji={o.emoji}
          selected={reasons.includes(o.value)}
          onPress={() =>
            setReasons(
              reasons.includes(o.value)
                ? reasons.filter((r) => r !== o.value)
                : [...reasons, o.value],
            )
          }
        />
      ))}
    </>
  );
}

function TargetCard() {
  const { colors } = useTheme();
  const [from, to] = colors.gradient.targetCard;
  return (
    <Card
      padded
      style={{
        borderWidth: 0,
        gap: space[3],
        backgroundColor: from,
        experimental_backgroundImage: `linear-gradient(112deg, ${from}, ${to})`,
      }}
    >
      <Text variant="labelLarge" tone="onBrandCardStrong">
        Rent Target
      </Text>
      <ProgressBar
        value={1}
        size="lg"
        glow
        accessibilityLabel="Rent target, fully funded"
      />
      <Text variant="titleLargeEmphasized" tone="onBrandCardStrong">
        100%
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  snackbarStage: { minHeight: 140 },
  stack: { gap: space[2] },
  selfStart: { alignSelf: "flex-start" },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space[3],
  },
});

/** Opens a native bottom sheet with list content and a footer action. */
function SheetDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label="Open sheet"
        variant="secondary"
        onPress={() => setOpen(true)}
      />
      <Sheet
        isPresented={open}
        onDismiss={() => setOpen(false)}
        title="Cover overspending"
        subtitle="Move money from a category with money available."
        footer={
          <Button label="Cover ₦4,200.00" onPress={() => setOpen(false)} />
        }
      >
        <ListGroup>
          <ListRow
            leading={<IconTile icon="🍲" />}
            title="Food"
            subtitle="Available"
            trailing={<Amount amount={25000000} currency="NGN" />}
            onPress={() => {}}
          />
          <ListRow
            leading={<IconTile icon="🎬" />}
            title="Fun money"
            subtitle="Available"
            trailing={<Amount amount={8000000} currency="NGN" />}
            onPress={() => {}}
          />
        </ListGroup>
      </Sheet>
    </>
  );
}
