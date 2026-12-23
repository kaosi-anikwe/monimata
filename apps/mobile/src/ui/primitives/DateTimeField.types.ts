export type DateTimeFieldProps = {
  /** A calendar date, "YYYY-MM-DD". */
  day: string;
  /** A time of day, "HH:MM" on the 24-hour clock. */
  time: string;
  onChangeDay: (day: string) => void;
  onChangeTime: (time: string) => void;
  /** The last date that can be picked. */
  maximumDate?: Date;
  /** What's wrong with the time, shown under it. */
  error?: string;
  /** The date's; the time's is `${testID}-time`. */
  testID?: string;
};
