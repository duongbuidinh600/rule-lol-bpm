import { describe, expect, it } from "vitest";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { AuthError } from "@/lib/ports/errors";

describe("StubAdminAuth adapter", () => {
  it("authenticates admin users, rejects wrong passwords (401) and non-admin accounts (403), and supports token refresh & signOut", async () => {
    const auth = new StubAdminAuth([
      {
        userId: "admin-uuid-1",
        email: "admin@bpm.lol",
        password: "secret-password",
        role: "admin",
      },
      {
        userId: "member-uuid-2",
        email: "member@bpm.lol",
        password: "member-password",
        role: "member",
      },
    ]);

    // Wrong password -> 401
    await expect(
      auth.signIn("admin@bpm.lol", "wrong"),
    ).rejects.toMatchObject({ status: 401 });

    // Non-admin user -> 403
    try {
      await auth.signIn("member@bpm.lol", "member-password");
      expect.unreachable("Expected 403 AuthError");
    } catch (error) {
      expect(error).toBeInstanceOf(AuthError);
      expect((error as AuthError).status).toBe(403);
    }

    // Valid admin sign in
    const { session, tokens } = await auth.signIn("admin@bpm.lol", "secret-password");
    expect(session).toEqual({
      userId: "admin-uuid-1",
      email: "admin@bpm.lol",
      role: "admin",
    });
    expect(await auth.verifyAccessToken(tokens.accessToken)).toEqual(session);

    // Expired access token fails verification, but refresh rotates cleanly
    auth.expireAccessToken(tokens.accessToken);
    expect(await auth.verifyAccessToken(tokens.accessToken)).toBeNull();

    const refreshed = await auth.refreshSession(tokens.refreshToken);
    expect(refreshed).not.toBeNull();
    expect(refreshed!.session).toEqual(session);
    expect(refreshed!.tokens.accessToken).not.toBe(tokens.accessToken);
    expect(await auth.verifyAccessToken(refreshed!.tokens.accessToken)).toEqual(session);

    // Sign out revokes active token
    await auth.signOut(refreshed!.tokens.accessToken);
    expect(await auth.verifyAccessToken(refreshed!.tokens.accessToken)).toBeNull();
  });
});
