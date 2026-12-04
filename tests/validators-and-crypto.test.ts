import { describe, expect, it } from "vitest";
import {
  generateSecureToken,
  hashToken,
  signPayload,
  timingSafeSecretCompare,
  verifySignedPayload,
} from "@/lib/crypto";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createMemberSchema,
  toggleCompletionSchema,
  verifyAccessTokenSchema,
} from "@/lib/validators";

describe("Crypto, Validation, and Rate Limiting", () => {
  it("generates unique high-entropy tokens and deterministic SHA-256 hashes", () => {
    const tokenA = generateSecureToken(32);
    const tokenB = generateSecureToken(32);
    expect(tokenA).not.toBe(tokenB);
    expect(tokenA.length).toBeGreaterThanOrEqual(40);

    const hashA1 = hashToken(tokenA);
    const hashA2 = hashToken(tokenA);
    expect(hashA1).toBe(hashA2);
    expect(hashA1).not.toBe(tokenA);
    expect(hashA1).toHaveLength(64);
  });

  it("signs and verifies HMAC payloads and rejects tampered signatures", () => {
    const secret = "test-signing-secret-at-least-32-chars";
    const token = signPayload(
      { kind: "member", memberId: "m1", exp: Date.now() + 60_000 },
      secret
    );
    const verified = verifySignedPayload<{
      kind: string;
      memberId: string;
      exp?: number;
    }>(token, secret);
    expect(verified?.memberId).toBe("m1");

    const tampered = `${token.slice(0, -2)}xx`;
    expect(verifySignedPayload(tampered, secret)).toBeNull();
  });

  it("performs constant-time secret comparison", () => {
    expect(timingSafeSecretCompare("alpha-secret", "alpha-secret")).toBe(true);
    expect(timingSafeSecretCompare("alpha-secret", "beta")).toBe(false);
  });

  it("validates member creation, private token, and toggle schemas", () => {
    expect(
      createMemberSchema.safeParse({
        displayName: "Rahul",
        role: "MEMBER",
      }).success
    ).toBe(true);

    expect(
      verifyAccessTokenSchema.safeParse({ token: "short" }).success
    ).toBe(false);

    expect(
      toggleCompletionSchema.safeParse({
        itemId: "not-a-uuid",
        isCompleted: true,
      }).success
    ).toBe(false);
  });

  it("enforces sliding rate limit caps", () => {
    const key = `test-rate-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });
});
