// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import * as AppleAuthentication from "expo-apple-authentication";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { appleSignInRequest } from "../providers";

jest.mock("expo-crypto", () => ({
  randomUUID: () => "00000000-0000-4000-8000-000000000000",
  digestStringAsync: async () => "hashed",
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
}));

// The real one looks for a development server's address first.
jest.mock("expo-linking", () => ({
  parse: (url: string) => ({
    queryParams: Object.fromEntries(new URLSearchParams(url.split("?")[1])),
  }),
}));

const platform = Platform.OS;

afterEach(() => {
  Platform.OS = platform;
  jest.restoreAllMocks();
});

describe("signing in with Apple", () => {
  it("sends the code on an iPhone, with no redirect", async () => {
    Platform.OS = "ios";
    jest.spyOn(AppleAuthentication, "isAvailableAsync").mockResolvedValue(true);
    jest.spyOn(AppleAuthentication, "signInAsync").mockResolvedValue({
      user: "001",
      state: null,
      email: null,
      fullName: null,
      realUserStatus: 1,
      identityToken: "token",
      authorizationCode: "c0de",
    });

    const request = await appleSignInRequest();

    expect(request).toMatchObject({
      identity_token: "token",
      authorization_code: "c0de",
    });
    expect(request).not.toHaveProperty("redirect_uri");
  });

  it("sends the code on Android with the redirect Apple was given", async () => {
    Platform.OS = "android";
    let asked = new URLSearchParams();
    jest
      .spyOn(WebBrowser, "openAuthSessionAsync")
      .mockImplementation(async (url) => {
        asked = new URLSearchParams(url.split("?")[1]);
        const state = asked.get("state");
        return {
          type: "success",
          url: `monimata-mobile://auth/apple?id_token=token&code=c0de&state=${state}`,
        };
      });

    const request = await appleSignInRequest();

    expect(request).toMatchObject({
      identity_token: "token",
      authorization_code: "c0de",
      redirect_uri: asked.get("redirect_uri"),
    });
    expect(asked.get("redirect_uri")).toMatch(/\/auth\/apple\/callback$/);
  });
});
