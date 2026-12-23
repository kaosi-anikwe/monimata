import { useEffect, useState } from "react";

/** `value` once it has stopped changing for `ms`: for asking the API about
 * something the user is still typing. */
export function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
