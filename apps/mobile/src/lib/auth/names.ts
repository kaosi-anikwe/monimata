import type { User } from "./types";

/** "Ada Obi", or the username of someone who gave no name. */
export function fullName(user: User | undefined): string {
  return (
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.username ||
    ""
  );
}
