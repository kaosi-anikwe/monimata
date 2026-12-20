/**
 * Data-layer check (development builds only). Shows the backend this build
 * talks to, the session, the user's first plan with a few cached reads from
 * it, and a change, so sign-in, the on-device cache and offline behaviour can
 * be checked on a phone.
 */
import {
  onlineManager,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { apiQuery, apiRequest } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import {
  signIn,
  signOut,
  useCurrentUser,
  useSession,
} from "@/lib/auth/session";
import { apiUrl, appVersion, authUrl } from "@/lib/config";
import { deviceStorage, userStorage } from "@/lib/storage/storage";
import {
  Amount,
  Button,
  layout,
  ListGroup,
  ListRow,
  space,
  Text,
  TextField,
  useTheme,
} from "@/ui";

export function DataLayerScreen() {
  const { colors } = useTheme();
  const signedIn = useSession((state) => state.status === "signedIn");
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "Data layer" }} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <Connection />
        <Session />
        {signedIn && <ServerData />}
        {signedIn && <Change />}
        <Cache />
      </ScrollView>
    </>
  );
}

function useOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
  );
}

function Connection() {
  const online = useOnline();
  const health = useQuery({
    ...apiQuery("/health"),
    meta: { persist: false },
    retry: false,
  });
  return (
    <ListGroup title="Connection">
      <ListRow
        title="Network"
        trailing={<Text>{online ? "Online" : "Offline"}</Text>}
      />
      <ListRow title="API" subtitle={apiUrl ?? "EXPO_PUBLIC_API_URL not set"} />
      <ListRow
        title="Auth hub"
        subtitle={authUrl ?? "EXPO_PUBLIC_CONSOLE_URL not set"}
      />
      <ListRow
        title="API health"
        subtitle={status(health)}
        trailing={
          <Button
            label="Check"
            size="sm"
            variant="secondary"
            onPress={() => void health.refetch()}
          />
        }
      />
      <ListRow title="App version" trailing={<Text>{appVersion}</Text>} />
    </ListGroup>
  );
}

function Session() {
  const session = useSession();
  const user = useCurrentUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const signingIn = useMutation({ mutationFn: signIn });
  const signingOut = useMutation({ mutationFn: () => signOut() });

  return (
    <ListGroup title="Session">
      <ListRow
        title="Status"
        trailing={<Text>{session.status}</Text>}
        subtitle={
          session.endedBecause === "expired"
            ? "Your session ended. Sign in again."
            : undefined
        }
      />
      {session.status === "signedIn" ? (
        <>
          <ListRow
            title={user.data?.email ?? session.userId ?? ""}
            subtitle={
              user.data
                ? `${user.data.first_name ?? ""} ${user.data.last_name ?? ""} · ${status(user)}`
                : status(user)
            }
          />
          <View style={styles.form}>
            <Button
              label="Sign out"
              variant="secondary"
              loading={signingOut.isPending}
              onPress={() => signingOut.mutate()}
            />
          </View>
        </>
      ) : (
        <View style={styles.form}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secure
            error={signingIn.error ? errorMessage(signingIn.error) : undefined}
          />
          <Button
            label="Sign in"
            loading={signingIn.isPending}
            disabled={!email || !password}
            onPress={() => signingIn.mutate({ email: email.trim(), password })}
          />
        </View>
      )}
    </ListGroup>
  );
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function ServerData() {
  const plans = useQuery(apiQuery("/plans"));
  const plan = plans.data?.[0];
  return (
    <>
      <ListGroup title="Plan">
        <ListRow
          title={plan ? plan.name : "Plans"}
          subtitle={
            plan
              ? `${plan.role} · ${plan.member_count} member${plan.member_count === 1 ? "" : "s"} · ${status(plans)}`
              : status(plans)
          }
          trailing={plans.data && <Text>{plans.data.length}</Text>}
        />
        {plans.data?.length === 0 && <CreatePlan />}
      </ListGroup>
      {plan && <PlanData planId={plan.id} />}
    </>
  );
}

/** A new account has no plan until the app makes one. */
function CreatePlan() {
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: () => apiRequest("post", "/plans", { body: {} }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: apiQuery("/plans").queryKey }),
  });
  return (
    <ListRow
      title="No plan yet"
      subtitle={
        create.error
          ? errorMessage(create.error)
          : "Sends POST /plans, which adds the default categories"
      }
      trailing={
        <Button
          label="Create"
          size="sm"
          variant="secondary"
          loading={create.isPending}
          onPress={() => create.mutate()}
        />
      }
    />
  );
}

function PlanData({ planId }: { planId: string }) {
  const month = currentMonth();
  const inPlan = { path: { plan_id: planId } };
  const currency = usePlanCurrency();
  const budget = useQuery(
    apiQuery("/plans/{plan_id}/budget", {
      params: { ...inPlan, query: { month } },
    }),
  );
  const accounts = useQuery(
    apiQuery("/plans/{plan_id}/accounts", { params: inPlan }),
  );
  const groups = useQuery(
    apiQuery("/plans/{plan_id}/category-groups", { params: inPlan }),
  );
  return (
    <ListGroup title="Server data">
      <ListRow
        title={`Ready to Assign · ${month}`}
        subtitle={status(budget)}
        trailing={
          budget.data && <Amount amount={budget.data.tbb} currency={currency} />
        }
      />
      <ListRow
        title="Accounts"
        subtitle={status(accounts)}
        trailing={accounts.data && <Text>{accounts.data.length}</Text>}
      />
      <ListRow
        title="Category groups"
        subtitle={status(groups)}
        trailing={groups.data && <Text>{groups.data.length}</Text>}
      />
    </ListGroup>
  );
}

/** A change that leaves the data as it is: tests the offline rule. */
function Change() {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => apiRequest("patch", "/nudges/settings", { body: {} }),
    onSuccess: (settings) =>
      queryClient.setQueryData(apiQuery("/nudges/settings").queryKey, settings),
  });
  return (
    <ListGroup title="Change">
      <ListRow
        title="Save nudge settings"
        subtitle={
          save.error
            ? errorMessage(save.error)
            : save.isSuccess
              ? `Saved at ${new Date(save.submittedAt).toLocaleTimeString()}`
              : "Sends PATCH /nudges/settings with no changes"
        }
        trailing={
          <Button
            label="Save"
            size="sm"
            variant="secondary"
            loading={save.isPending}
            onPress={() => save.mutate()}
          />
        }
      />
    </ListGroup>
  );
}

/** Every second: the cache and the stores change without telling React. */
function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** What's on the phone at `now`, read fresh on each tick. */
function snapshot(
  queryClient: QueryClient,
  userId: string | null,
  now: number,
) {
  const user = userId ? userStorage(userId) : null;
  return {
    queries: queryClient
      .getQueryCache()
      .getAll()
      .map((query) => ({
        hash: query.queryHash,
        status: `${query.state.status} · ${ago(query.state.dataUpdatedAt, now)}`,
      })),
    device: deviceStorage().getAllKeys().join(", ") || "empty",
    user: user
      ? `${user.getAllKeys().join(", ") || "empty"} · ${user.size} bytes`
      : "none",
  };
}

function Cache() {
  const queryClient = useQueryClient();
  const userId = useSession((state) => state.userId);
  const now = useNow();
  const phone = snapshot(queryClient, userId, now);
  return (
    <ListGroup title="On the phone">
      {phone.queries.map((query) => (
        <ListRow key={query.hash} title={query.hash} subtitle={query.status} />
      ))}
      <ListRow title="Device store" subtitle={phone.device} />
      <ListRow title="User store" subtitle={phone.user} />
      <View style={styles.form}>
        <Button
          label="Refresh all"
          variant="secondary"
          onPress={() => void queryClient.invalidateQueries()}
        />
      </View>
    </ListGroup>
  );
}

function status(query: UseQueryResult<unknown>): string {
  if (query.fetchStatus === "paused") {
    return query.data
      ? `Offline · from the cache, ${ago(query.dataUpdatedAt)}`
      : "Offline · nothing cached";
  }
  if (query.isFetching) return query.data ? "Refreshing…" : "Loading…";
  if (query.error) {
    return query.data
      ? `${errorMessage(query.error)} Showing the cache.`
      : errorMessage(query.error);
  }
  if (query.data === undefined) return "Not loaded";
  return `Updated ${ago(query.dataUpdatedAt)}`;
}

function ago(timestamp: number, now = Date.now()): string {
  if (!timestamp) return "never";
  const seconds = Math.round((now - timestamp) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  return new Date(timestamp).toLocaleString();
}

const styles = StyleSheet.create({
  content: {
    padding: layout.screenPadding,
    gap: layout.sectionGap,
  },
  form: {
    gap: space[3],
    paddingVertical: space[3],
  },
});
