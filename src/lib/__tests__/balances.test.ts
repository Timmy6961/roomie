import { describe, expect, it } from "vitest";
import { computeBalances, simplifyDebts, splitEqually } from "../balances";

describe("splitEqually", () => {
  it("distributes indivisible cents cleanly without losing a cent", () => {
    const splits = splitEqually(1000, ["a", "b", "c"]);
    expect(splits).toEqual([
      { member_id: "a", share_cents: 334 },
      { member_id: "b", share_cents: 333 },
      { member_id: "c", share_cents: 333 },
    ]);
    expect(splits.reduce((s, x) => s + x.share_cents, 0)).toBe(1000);
  });

  it("handles empty member lists", () => {
    expect(splitEqually(500, [])).toEqual([]);
  });
});

describe("computeBalances + simplifyDebts", () => {
  it("computes exact nets and simplifies circular debts", () => {
    // A pays 60 for A,B,C (20 each) -> A +40, B -20, C -20
    // B pays 30 for A,B,C (10 each) -> A +30, B 0, C -30
    const balances = computeBalances(
      ["A", "B", "C"],
      [
        { amount_cents: 6000, paid_by: "A", splits: splitEqually(6000, ["A", "B", "C"]) },
        { amount_cents: 3000, paid_by: "B", splits: splitEqually(3000, ["A", "B", "C"]) },
      ],
      [],
    );

    expect(balances.reduce((s, b) => s + b.netCents, 0)).toBe(0);
    expect(balances.find((b) => b.memberId === "A")?.netCents).toBe(3000);
    expect(balances.find((b) => b.memberId === "B")?.netCents).toBe(0);
    expect(balances.find((b) => b.memberId === "C")?.netCents).toBe(-3000);

    // Only 1 transfer needed: C -> A for 30.00
    expect(simplifyDebts(balances)).toEqual([{ from: "C", to: "A", amountCents: 3000 }]);
  });

  it("zeros out balances once settlements are recorded", () => {
    const expenses = [
      { amount_cents: 4500, paid_by: "alex", splits: splitEqually(4500, ["alex", "sam"]) },
    ];
    const before = computeBalances(["alex", "sam"], expenses, []);
    const payments = simplifyDebts(before);
    expect(payments).toEqual([{ from: "sam", to: "alex", amountCents: 2250 }]);

    const after = computeBalances(
      ["alex", "sam"],
      expenses,
      [{ from_member: "sam", to_member: "alex", amount_cents: 2250 }],
    );
    expect(simplifyDebts(after)).toEqual([]);
    expect(after.every((b) => b.netCents === 0)).toBe(true);
  });

  it("minimizes payments across 4 housemates to at most n-1 transfers", () => {
    const balances = [
      { memberId: "a", netCents: 5000 },
      { memberId: "b", netCents: 2000 },
      { memberId: "c", netCents: -4000 },
      { memberId: "d", netCents: -3000 },
    ];
    const payments = simplifyDebts(balances);
    expect(payments.length).toBeLessThanOrEqual(3);
    // Applying the payments zeroes everyone out
    const nets = new Map(balances.map((b) => [b.memberId, b.netCents]));
    for (const p of payments) {
      nets.set(p.from, (nets.get(p.from) ?? 0) + p.amountCents);
      nets.set(p.to, (nets.get(p.to) ?? 0) - p.amountCents);
    }
    expect([...nets.values()].every((v) => v === 0)).toBe(true);
  });
});
