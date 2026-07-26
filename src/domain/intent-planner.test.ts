import { describe, expect, it } from "vitest";

import {
  COFFEE_SHOP_NODE_IDS,
  IntentPlanningError,
  createCoffeeShopUIDR,
  planDesignIntent,
} from "./index";

const ids = COFFEE_SHOP_NODE_IDS;

describe("deterministic intent planner", () => {
  it("plans a local spacing change for 太拥挤", () => {
    const uidr = createCoffeeShopUIDR();
    const first = planDesignIntent(uidr, {
      prompt: "这里太拥挤了",
      selection: [ids.hero],
    });
    const second = planDesignIntent(uidr, {
      prompt: "这里太拥挤了",
      selection: [ids.hero],
    });

    expect(first).toEqual(second);
    expect(first).toMatchObject({
      baseVersion: uidr.revision,
      intent: "reduce_crowding",
      scope: [ids.hero],
      status: "proposed",
      acceptance: [
        "scope_only",
        "no_overflow@375px",
        "no_overflow@1440px",
      ],
    });
    expect(first.operations[0]).toMatchObject({
      op: "set_class",
      target: ids.hero,
    });
    expect("value" in first.operations[0] && first.operations[0].value).toContain(
      "md:gap-12",
    );
  });

  it("plans a visual emphasis change for 更突出", () => {
    const uidr = createCoffeeShopUIDR();
    const transaction = planDesignIntent(uidr, {
      prompt: "让这个按钮更突出",
      selection: [ids.heroPrimaryAction],
    });

    expect(transaction.intent).toBe("increase_emphasis");
    expect(transaction.operations[0]).toMatchObject({
      op: "set_class",
      target: ids.heroPrimaryAction,
    });
    expect(
      "value" in transaction.operations[0] && transaction.operations[0].value,
    ).toContain("ring-2");
  });

  it("extracts quoted replacement copy and targets selected text", () => {
    const uidr = createCoffeeShopUIDR();
    const transaction = planDesignIntent(uidr, {
      prompt: "把文案改成“今天就来喝一杯”",
      selection: [ids.heroHeading],
    });

    expect(transaction.intent).toBe("change_copy");
    expect(transaction.operations).toEqual([
      {
        id: `${transaction.id}_op_01`,
        op: "set_text",
        target: ids.heroHeading,
        path: "text",
        value: "今天就来喝一杯",
      },
    ]);
    expect(transaction.restatement).toContain("今天就来喝一杯");
  });

  it("uses the common parent as multi-selection scope", () => {
    const uidr = createCoffeeShopUIDR();
    const transaction = planDesignIntent(uidr, {
      prompt: "这里太拥挤",
      selection: [ids.heroHeading, ids.heroBody],
    });

    expect(transaction.scope).toEqual([ids.heroContent]);
    expect(transaction.operations[0]?.target).toBe(ids.heroContent);
  });

  it("asks callers for concrete copy instead of inventing it", () => {
    const uidr = createCoffeeShopUIDR();

    expect(() =>
      planDesignIntent(uidr, {
        prompt: "改一下文案",
        selection: [ids.heroHeading],
      }),
    ).toThrowError(IntentPlanningError);
  });
});
