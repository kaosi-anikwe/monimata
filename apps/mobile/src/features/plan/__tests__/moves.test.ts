import type { BudgetChange, BudgetMove } from "@monimata/shared-types";

import { describeChange, moveLines } from "../moves";
import { recordChange, useUndoStack } from "../undo";

const ref = (name: string) => ({ id: name, name, emoji: null });

function move(
  from: string | null,
  to: string | null,
  amount: number,
): BudgetMove {
  return {
    id: `${from}-${to}`,
    change_id: "c",
    kind: "move",
    month: "2026-12",
    from_category: from ? ref(from) : null,
    to_category: to ? ref(to) : null,
    amount,
    created_at: "2026-12-21T10:00:00Z",
  };
}

function change(
  kind: BudgetChange["kind"],
  ...moves: BudgetMove[]
): BudgetChange {
  return {
    id: "c",
    kind,
    month: "2026-12",
    created_at: "2026-12-21T10:00:00Z",
    undone: false,
    moves,
  };
}

test("a change is told the way it happened", () => {
  expect(
    describeChange(change("assign", move(null, "Rent", 20_000_000)), "NGN"),
  ).toBe("Assigned ₦20,000.00 to Rent");
  expect(
    describeChange(change("assign", move("Rent", null, 5_000_000)), "NGN"),
  ).toBe("Moved ₦5,000.00 from Rent to Ready to Assign");
  expect(
    describeChange(
      change("move", move("Fitness", "Eating out", 4_200_000)),
      "NGN",
    ),
  ).toBe("Moved ₦4,200.00 from Fitness to Eating out");
  expect(
    describeChange(
      change(
        "cover",
        move(null, "Eating out", 1_000_000),
        move("Fitness", "Eating out", 3_000_000),
      ),
      "NGN",
    ),
  ).toBe("Covered ₦4,000.00 of Eating out's overspending");
});

test("Recent moves rows read as in the design", () => {
  expect(moveLines(move(null, "Groceries", 1))).toEqual({
    title: "From Ready to Assign",
    subtitle: "Assigned to Groceries",
  });
  expect(moveLines(move("Fitness", "Eating out", 1))).toEqual({
    title: "From Fitness",
    subtitle: "Moved to Eating out",
  });
  expect(moveLines(move("Rent", null, 1))).toEqual({
    title: "From Rent",
    subtitle: "Moved to Ready to Assign",
  });
});

test("undo and redo step this plan's latest change; a new one clears redo", () => {
  useUndoStack.setState({ done: [], undone: [], notice: null });
  recordChange("plan-a", "a1", "First");
  recordChange("plan-b", "b1", "Other plan");
  recordChange("plan-a", "a2", "Second");

  useUndoStack.getState().stepped("undo", "plan-a");
  let state = useUndoStack.getState();
  expect(state.done.map((e) => e.changeId)).toEqual(["a1", "b1"]);
  expect(state.undone.map((e) => e.changeId)).toEqual(["a2"]);
  expect(state.notice).toMatchObject({
    message: "Undone: Second",
    action: "redo",
  });

  recordChange("plan-a", "a3", "Third");
  state = useUndoStack.getState();
  expect(state.undone).toEqual([]);
  expect(state.done.map((e) => e.changeId)).toEqual(["a1", "b1", "a3"]);
});
