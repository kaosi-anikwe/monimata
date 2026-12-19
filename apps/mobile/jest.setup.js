// Reanimated 4.7's bundled mock still runs its native initialiser under Jest
// and throws, so tests use this minimal stand-in. Animations resolve to their
// end value immediately; CSS transition styles are inert. Extend it when
// src/ui uses more of the API.
jest.mock("react-native-reanimated", () => {
  const { View, Text, ScrollView, Image } = require("react-native");
  const Animated = {
    View,
    Text,
    ScrollView,
    Image,
    createAnimatedComponent: (c) => c,
  };
  const toValue = (v) => v;
  const sharedValue = (initial) => {
    const sv = { value: initial };
    sv.get = () => sv.value;
    sv.set = (next) => {
      sv.value = typeof next === "function" ? next(sv.value) : next;
    };
    return sv;
  };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue: sharedValue,
    useAnimatedStyle: (factory) => factory(),
    useAnimatedProps: (factory) => factory(),
    useDerivedValue: (factory) => sharedValue(factory()),
    useReducedMotion: () => false,
    withSpring: toValue,
    withTiming: toValue,
    withDelay: (_delay, value) => value,
    Easing: { bezier: () => (t) => t, linear: (t) => t },
    cubicBezier: () => "ease-out",
    ReduceMotion: { System: "system", Always: "always", Never: "never" },
  };
});
