import { findCommonParent, traverseSubtree } from "./tree";
import type {
  AtomicDesignOperation,
  DesignIntent,
  DesignTransaction,
} from "./transaction";
import type { NodeId, UIDRDocument, UIDRNode } from "./uidr";

export type IntentPlanningErrorCode =
  | "EMPTY_PROMPT"
  | "EMPTY_SELECTION"
  | "UNKNOWN_SELECTION"
  | "UNRELATED_SELECTION"
  | "UNSUPPORTED_INTENT"
  | "MISSING_REPLACEMENT_TEXT"
  | "NO_TEXT_TARGET";

export class IntentPlanningError extends Error {
  constructor(
    public readonly code: IntentPlanningErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "IntentPlanningError";
  }
}

export interface PlanDesignIntentInput {
  prompt: string;
  selection: readonly NodeId[];
  /** Explicit text wins over text parsed from the prompt. */
  replacementText?: string;
  /** Useful when a caller already allocated a persisted transaction id. */
  transactionId?: string;
}

function hash(value: string): string {
  let result = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 0x01000193);
  }
  return (result >>> 0).toString(16).padStart(8, "0");
}

function normalizePrompt(prompt: string): string {
  return prompt.trim().replace(/\s+/gu, " ");
}

function detectIntent(prompt: string): DesignIntent {
  if (
    /(?:改|换)(?:一下)?(?:这段|这里|按钮|标题|正文|文字|文案)|(?:文案|文字|标题).*(?:改|换)|(?:改成|改为|换成|换为)/u.test(
      prompt,
    )
  ) {
    return "change_copy";
  }
  if (/太(?:过于)?拥挤|拥挤|太挤|松一点|宽松|增加留白|加大间距/u.test(prompt)) {
    return "reduce_crowding";
  }
  if (/更突出|突出一点|更醒目|强调|加强视觉|提升层级|视觉重心/u.test(prompt)) {
    return "increase_emphasis";
  }
  throw new IntentPlanningError(
    "UNSUPPORTED_INTENT",
    "The first planner supports crowding, emphasis, and copy-change prompts.",
  );
}

interface QuotedMatch {
  index: number;
  value: string;
}

function quotedStrings(prompt: string): QuotedMatch[] {
  const patterns = [
    /“([^”]+)”/gu,
    /「([^」]+)」/gu,
    /『([^』]+)』/gu,
    /"([^"]+)"/gu,
    /'([^']+)'/gu,
  ];
  const matches: QuotedMatch[] = [];

  for (const pattern of patterns) {
    for (const match of prompt.matchAll(pattern)) {
      matches.push({ index: match.index ?? 0, value: match[1].trim() });
    }
  }

  return matches.sort((left, right) => left.index - right.index);
}

function extractReplacementText(
  prompt: string,
  explicitText: string | undefined,
): string {
  const explicit = explicitText?.trim();
  if (explicit) return explicit;

  const quoted = quotedStrings(prompt);
  const lastQuoted = quoted[quoted.length - 1]?.value;
  if (lastQuoted) return lastQuoted;

  const keywordMatch = prompt.match(
    /(?:改成|改为|换成|换为|文案(?:是|为|：|:))\s*(.+)$/u,
  );
  const captured = keywordMatch?.[1]
    ?.trim()
    .replace(/^[：:，,。.!！?？\s]+|[。.!！?？\s]+$/gu, "");
  if (captured) return captured;

  throw new IntentPlanningError(
    "MISSING_REPLACEMENT_TEXT",
    "A copy-change prompt must include the replacement text.",
  );
}

function classTokens(className: string | undefined): string[] {
  return (className ?? "").trim().split(/\s+/u).filter(Boolean);
}

function replaceClassGroups(
  className: string | undefined,
  remove: RegExp,
  additions: readonly string[],
): string {
  const preserved = classTokens(className).filter((token) => !remove.test(token));
  return [...new Set([...preserved, ...additions])].join(" ");
}

function spaciousClassName(className: string | undefined): string {
  return replaceClassGroups(
    className,
    /^(?:(?:sm|md|lg|xl|2xl):)*(?:gap(?:-[xy])?|p[trblxy]?)-/u,
    ["gap-8", "p-8", "md:gap-12", "md:p-12"],
  );
}

function emphasizedClassName(className: string | undefined): string {
  return replaceClassGroups(
    className,
    /^(?:(?:sm|md|lg|xl|2xl):)*(?:shadow|ring)(?:-|$)/u,
    [
      "relative",
      "z-10",
      "ring-2",
      "ring-amber-500/40",
      "shadow-xl",
      "shadow-amber-950/20",
    ],
  );
}

function effectiveClassName(node: UIDRNode): string | undefined {
  return (
    node.className ??
    (typeof node.style?.className === "string"
      ? node.style.className
      : undefined)
  );
}

const EDITABLE_TEXT_SLOTS = ["text", "heading", "body", "label"] as const;

function editableTextSlot(node: UIDRNode): string | null {
  const preferred = EDITABLE_TEXT_SLOTS.find(
    (slot) => typeof node.content?.[slot] === "string",
  );
  if (preferred) return preferred;

  const fallback = Object.entries(node.content ?? {}).find(
    ([, value]) => typeof value === "string",
  );
  return fallback?.[0] ?? null;
}

function labelForNode(node: UIDRNode): string {
  const slot = editableTextSlot(node);
  const content = slot ? node.content?.[slot] : undefined;
  return node.name ?? (typeof content === "string" ? content : node.role);
}

interface TextTarget {
  node: UIDRNode;
  slot: string;
}

function findTextTarget(
  uidr: UIDRDocument,
  selectedIds: readonly NodeId[],
): TextTarget | null {
  for (const selectedId of selectedIds) {
    const selected = uidr.nodes[selectedId];
    const slot = selected ? editableTextSlot(selected) : null;
    if (selected && slot) return { node: selected, slot };
  }

  for (const selectedId of selectedIds) {
    const match = traverseSubtree(uidr, selectedId).find(
      ({ node }) => editableTextSlot(node) !== null,
    );
    if (match) {
      return {
        node: match.node,
        slot: editableTextSlot(match.node) as string,
      };
    }
  }

  return null;
}

function transactionIdFor(
  uidr: UIDRDocument,
  prompt: string,
  selection: readonly NodeId[],
  replacementText: string | undefined,
): string {
  return `tx_${hash(
    [uidr.revision, prompt, ...selection, replacementText ?? ""].join("|"),
  )}`;
}

/**
 * A deliberately small, deterministic planner for the first end-to-end demo.
 * It never calls a model and therefore produces an auditable baseline.
 */
export function planDesignIntent(
  uidr: UIDRDocument,
  input: PlanDesignIntentInput,
): DesignTransaction {
  const prompt = normalizePrompt(input.prompt);
  if (!prompt) {
    throw new IntentPlanningError("EMPTY_PROMPT", "Prompt cannot be empty.");
  }

  const selection = [...new Set(input.selection)];
  if (selection.length === 0) {
    throw new IntentPlanningError(
      "EMPTY_SELECTION",
      "Select at least one UIDR node before planning a local change.",
    );
  }

  const missing = selection.filter((nodeId) => !uidr.nodes[nodeId]);
  if (missing.length > 0) {
    throw new IntentPlanningError(
      "UNKNOWN_SELECTION",
      `Selection contains missing UIDR nodes: ${missing.join(", ")}.`,
    );
  }

  const commonParent = findCommonParent(uidr, selection);
  if (!commonParent) {
    throw new IntentPlanningError(
      "UNRELATED_SELECTION",
      "Selected nodes do not share a page tree.",
    );
  }

  const intent = detectIntent(prompt);
  const replacementText =
    intent === "change_copy"
      ? extractReplacementText(prompt, input.replacementText)
      : undefined;
  const transactionId =
    input.transactionId ??
    transactionIdFor(uidr, prompt, selection, replacementText);
  const scope = [commonParent];
  let restatement: string;
  let operations: AtomicDesignOperation[];

  if (intent === "reduce_crowding") {
    const target = uidr.nodes[commonParent];
    restatement = `我理解为：增加「${labelForNode(target)}」的留白和元素间距，不改文案。`;
    operations = [
      {
        id: `${transactionId}_op_01`,
        op: "set_class",
        target: target.id,
        value: spaciousClassName(effectiveClassName(target)),
      },
    ];
  } else if (intent === "increase_emphasis") {
    const target =
      selection.length === 1 ? uidr.nodes[selection[0]] : uidr.nodes[commonParent];
    restatement = `我理解为：增强「${labelForNode(target)}」的视觉层级，让它更突出，不改文案。`;
    operations = [
      {
        id: `${transactionId}_op_01`,
        op: "set_class",
        target: target.id,
        value: emphasizedClassName(effectiveClassName(target)),
      },
    ];
  } else {
    const target = findTextTarget(uidr, selection);
    if (!target) {
      throw new IntentPlanningError(
        "NO_TEXT_TARGET",
        "The selected UIDR subtree contains no editable text node.",
      );
    }
    restatement = `我理解为：将「${labelForNode(target.node)}」的文案改为“${replacementText}”，不改布局和样式。`;
    operations = [
      {
        id: `${transactionId}_op_01`,
        op: "set_text",
        target: target.node.id,
        path: target.slot,
        value: replacementText as string,
      },
    ];
  }

  return {
    id: transactionId,
    baseVersion: uidr.revision,
    intent,
    prompt,
    scope,
    restatement,
    operations,
    acceptance: ["scope_only", "no_overflow@375px", "no_overflow@1440px"],
    status: "proposed",
  };
}

export const planIntent = planDesignIntent;
