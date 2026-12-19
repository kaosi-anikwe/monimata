// Reanimated 4.7's bundled mock still runs its native initialiser under Jest
// and throws, so tests use this minimal stand-in. Animations resolve to their
// end value immediately. Extend it when src/ui uses more of the API.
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
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue: (value) => ({ value }),
    useAnimatedStyle: (factory) => factory(),
    useDerivedValue: (factory) => ({ value: factory() }),
    withSpring: toValue,
    withTiming: toValue,
    withDelay: (_delay, value) => value,
    ReduceMotion: { System: "system", Always: "always", Never: "never" },
  };
});
