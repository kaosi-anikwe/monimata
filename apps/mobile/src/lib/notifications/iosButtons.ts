import { requireOptionalNativeModule } from "expo";

/**
 * `modules/ios-pushes`. iOS starts the app for a button without its
 * JavaScript, so the module sends every Confirm, with the pass that came in the
 * push. It needs to know where. Null on Android and in older iOS builds.
 */
export const iosButtons = requireOptionalNativeModule<{
  confirmAt: (address: string) => void;
}>("PushButtons");
