import { describe, expect, it } from "vitest";

import {
  COFFEE_SHOP_NODE_IDS,
  collectDescendantIds,
  createCoffeeShopUIDR,
  findCommonParent,
  traverseSubtree,
} from "./index";

const ids = COFFEE_SHOP_NODE_IDS;

describe("UIDR tree helpers", () => {
  it("traverses a subtree in stable pre-order", () => {
    const uidr = createCoffeeShopUIDR();
    const entries = traverseSubtree(uidr, ids.heroContent);

    expect(entries.map((entry) => entry.id)).toEqual([
      ids.heroContent,
      ids.heroEyebrow,
      ids.heroHeading,
      ids.heroBody,
      ids.heroActions,
      ids.heroPrimaryAction,
      ids.heroSecondaryAction,
    ]);
    expect(entries[1]).toMatchObject({
      parentId: ids.heroContent,
      depth: 1,
    });
  });

  it("collects descendants with optional inclusion of the root", () => {
    const uidr = createCoffeeShopUIDR();

    expect(collectDescendantIds(uidr, ids.heroActions)).toEqual(
      new Set([ids.heroPrimaryAction, ids.heroSecondaryAction]),
    );
    expect(
      collectDescendantIds(uidr, ids.heroActions, { includeSelf: true }),
    ).toEqual(
      new Set([
        ids.heroActions,
        ids.heroPrimaryAction,
        ids.heroSecondaryAction,
      ]),
    );
  });

  it("finds the lowest common parent for a multi-selection", () => {
    const uidr = createCoffeeShopUIDR();

    expect(
      findCommonParent(uidr, [ids.heroHeading, ids.heroBody]),
    ).toBe(ids.heroContent);
    expect(
      findCommonParent(uidr, [ids.heroHeading, ids.heroImage]),
    ).toBe(ids.hero);
    expect(findCommonParent(uidr, [ids.hero, ids.heroHeading])).toBe(
      ids.hero,
    );
    expect(findCommonParent(uidr, [])).toBeNull();
  });
});
