import { describe, expect, it } from "vitest";

import {
  COFFEE_SHOP_NODE_IDS,
  ScopeValidationError,
  TransactionApplicationError,
  applyAtomicOperations,
  applyTransaction,
  createCoffeeShopUIDR,
  createNextRevision,
  validateOperationScope,
  type DesignTransaction,
} from "./index";

const ids = COFFEE_SHOP_NODE_IDS;

describe("scope validation", () => {
  it("allows scope roots and descendants, while rejecting siblings", () => {
    const uidr = createCoffeeShopUIDR();
    const valid = validateOperationScope(uidr, [ids.hero], [
      {
        op: "set_text",
        target: ids.heroHeading,
        value: "A better morning.",
      },
    ]);
    const invalid = validateOperationScope(uidr, [ids.hero], [
      {
        op: "set_text",
        target: ids.featuresHeading,
        value: "Outside the hero",
      },
    ]);

    expect(valid.valid).toBe(true);
    expect(valid.allowedNodeIds.has(ids.heroHeading)).toBe(true);
    expect(invalid.valid).toBe(false);
    expect(invalid.violations[0]?.code).toBe("TARGET_OUTSIDE_SCOPE");
  });
});

describe("atomic UIDR operations", () => {
  it("applies text, class and prop operations without mutating its input", () => {
    const uidr = createCoffeeShopUIDR();
    const beforeHeading = uidr.nodes[ids.heroHeading];
    const result = applyAtomicOperations(uidr, [
      {
        op: "set_text",
        target: ids.heroHeading,
        path: "content.text",
        value: "Coffee worth slowing down for.",
      },
      {
        op: "set_class",
        target: ids.heroHeading,
        value: "  text-6xl   font-serif  ",
      },
      {
        op: "set_prop",
        target: ids.heroHeading,
        name: "aria-label",
        value: "Coffee worth slowing down for",
      },
    ]);

    expect(uidr.nodes[ids.heroHeading]).toBe(beforeHeading);
    expect(uidr.nodes[ids.heroHeading].content?.text).toBe(
      "Coffee with a slower rhythm.",
    );
    expect(result.uidr.nodes[ids.heroHeading]).toMatchObject({
      content: { text: "Coffee worth slowing down for." },
      className: "text-6xl font-serif",
      props: { "aria-label": "Coffee worth slowing down for" },
    });
    expect(result.changedNodeIds).toEqual([ids.heroHeading]);
    expect(result.uidr.revision).toBe(uidr.revision);
  });

  it("applies an approved transaction and advances revision deterministically", () => {
    const uidr = createCoffeeShopUIDR();
    const transaction: DesignTransaction = {
      id: "tx_copy_001",
      baseVersion: uidr.revision,
      intent: "change_copy",
      prompt: "改文案",
      scope: [ids.hero],
      restatement: "修改 hero 标题",
      operations: [
        {
          id: "op_copy_001",
          op: "set_text",
          target: ids.heroHeading,
          value: "A thoughtful cup, every day.",
        },
      ],
      acceptance: ["scope_only"],
      status: "approved",
    };

    const result = applyTransaction(uidr, transaction);

    expect(result.uidr.revision).toBe(
      createNextRevision(uidr.revision, transaction.id),
    );
    expect(result.uidr.nodes[ids.heroHeading].content?.text).toBe(
      "A thoughtful cup, every day.",
    );
    expect(
      result.uidr.nodes[ids.heroHeading].provenance
        .lastModifiedByTransactionId,
    ).toBe(transaction.id);
    expect(result.transaction.status).toBe("applied");
  });

  it("protects the stable DOM locator from prop edits", () => {
    const uidr = createCoffeeShopUIDR();

    expect(() =>
      applyAtomicOperations(uidr, [
        {
          op: "set_prop",
          target: ids.hero,
          name: "data-uidr",
          value: "node_replaced",
        },
      ]),
    ).toThrowError("data-uidr is a stable locator");
  });

  it("keeps component props and accent-derived presentation in sync", () => {
    const uidr = createCoffeeShopUIDR();
    uidr.nodes[ids.hero] = {
      ...uidr.nodes[ids.hero],
      className: "hero-visual hero-visual--apricot",
      props: { accent: "apricot" },
      style: {
        className: "hero-visual hero-visual--apricot",
        background: "token:color-apricot",
      },
      component: {
        name: "HeroVisual",
        props: { accent: "apricot" },
      },
    };

    const result = applyAtomicOperations(uidr, [
      {
        op: "set_prop",
        target: ids.hero,
        name: "accent",
        value: "sage",
      },
    ]);
    const hero = result.uidr.nodes[ids.hero];

    expect(hero.props?.accent).toBe("sage");
    expect(hero.component?.props?.accent).toBe("sage");
    expect(hero.className).toBe("hero-visual hero-visual--sage");
    expect(hero.style).toMatchObject({
      className: "hero-visual hero-visual--sage",
      background: "token:color-sage",
    });
  });

  it("applies only explicitly approved operations in partial approval", () => {
    const uidr = createCoffeeShopUIDR();
    const transaction: DesignTransaction = {
      id: "tx_partial_001",
      baseVersion: uidr.revision,
      intent: "custom",
      prompt: "改标题，不改按钮",
      scope: [ids.hero],
      restatement: "只接受标题修改",
      operations: [
        {
          id: "op_heading",
          op: "set_text",
          target: ids.heroHeading,
          value: "Accepted heading",
        },
        {
          id: "op_button",
          op: "set_text",
          target: ids.heroPrimaryAction,
          value: "Rejected button",
        },
      ],
      acceptance: ["scope_only"],
      status: "partially_approved",
      approval: {
        approvedOperationIds: ["op_heading"],
        rejectedOperationIds: ["op_button"],
      },
    };

    const result = applyTransaction(uidr, transaction, {
      nextVersion: "v_partial_002",
    });

    expect(result.uidr.revision).toBe("v_partial_002");
    expect(result.uidr.nodes[ids.heroHeading].content?.text).toBe(
      "Accepted heading",
    );
    expect(result.uidr.nodes[ids.heroPrimaryAction].content?.text).toBe(
      "Explore the menu",
    );
  });

  it("rejects stale and out-of-scope transactions before returning state", () => {
    const uidr = createCoffeeShopUIDR();
    const base: DesignTransaction = {
      id: "tx_bad",
      baseVersion: "v_stale",
      intent: "change_copy",
      prompt: "改文案",
      scope: [ids.hero],
      restatement: "修改文案",
      operations: [
        {
          op: "set_text",
          target: ids.featuresHeading,
          value: "Not allowed",
        },
      ],
      acceptance: ["scope_only"],
      status: "approved",
    };

    expect(() => applyTransaction(uidr, base)).toThrowError(
      TransactionApplicationError,
    );
    expect(() =>
      applyTransaction(uidr, { ...base, baseVersion: uidr.revision }),
    ).toThrowError(ScopeValidationError);
  });
});
