/**
 * Q66: a sign-in that went through says so before the page moves on. The
 * button shows a tick and the phone gives a success tap, held long enough
 * to see; the next page then says who's signed in.
 */
import { successFeedback } from "@/ui";

/** How long the tick shows before the next page. */
export const CONFIRM_MS = 600;

export async function confirmSuccess(): Promise<void> {
  successFeedback();
  await new Promise((resolve) => setTimeout(resolve, CONFIRM_MS));
}
