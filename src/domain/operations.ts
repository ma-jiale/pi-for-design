import {
  getApprovedOperations,
  type AtomicDesignOperation,
  type DesignTransaction,
} from "./transaction";
import {
  ScopeValidationError,
  validateOperationScope,
  validateTransactionScope,
} from "./scope";
import type {
  JsonValue,
  NodeId,
  UIDRDocument,
  UIDRNode,
  VersionId,
} from "./uidr";

export type OperationApplicationErrorCode =
  | "NODE_NOT_FOUND"
  | "INVALID_TEXT_PATH"
  | "INVALID_PROP_NAME"
  | "IMMUTABLE_LOCATOR"
  | "INVALID_PROP_VALUE"
  | "UNKNOWN_OPERATION";

export class OperationApplicationError extends Error {
  constructor(
    public readonly code: OperationApplicationErrorCode,
    message: string,
    public readonly operation?: AtomicDesignOperation,
  ) {
    super(message);
    this.name = "OperationApplicationError";
  }
}

export type TransactionApplicationErrorCode =
  | "STALE_BASE_VERSION"
  | "INVALID_STATUS"
  | "EMPTY_TRANSACTION"
  | "INVALID_PARTIAL_APPROVAL"
  | "INVALID_NEXT_VERSION";

export class TransactionApplicationError extends Error {
  constructor(
    public readonly code: TransactionApplicationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "TransactionApplicationError";
  }
}

export interface ApplyOperationsOptions {
  transactionId?: string;
  scope?: readonly NodeId[];
}

export interface ApplyOperationsResult {
  uidr: UIDRDocument;
  changedNodeIds: NodeId[];
}

function isSafeRecordKey(key: string): boolean {
  return (
    key.length > 0 &&
    key !== "__proto__" &&
    key !== "prototype" &&
    key !== "constructor"
  );
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).every(
    ([key, child]) => isSafeRecordKey(key) && isJsonValue(child),
  );
}

const TEXT_SLOT_PRIORITY = ["text", "heading", "body", "label"] as const;

function textSlot(node: UIDRNode, path: string | undefined): string {
  const inferred = TEXT_SLOT_PRIORITY.find(
    (slot) => typeof node.content?.[slot] === "string",
  );
  const normalized = (path ?? inferred ?? "text")
    .trim()
    .replace(/^content\./, "");
  if (!isSafeRecordKey(normalized) || normalized.includes(".")) {
    throw new OperationApplicationError(
      "INVALID_TEXT_PATH",
      `Text path "${path ?? ""}" must name one flat content slot.`,
    );
  }
  return normalized;
}

function normalizeClassName(value: string): string {
  return value.trim().split(/\s+/u).filter(Boolean).join(" ");
}

function replaceAccent(value: string, previous: string, next: string): string {
  return value
    .replaceAll(`--${previous}`, `--${next}`)
    .replaceAll(`color-${previous}`, `color-${next}`);
}

function applyToNode(
  node: UIDRNode,
  operation: AtomicDesignOperation,
  transactionId?: string,
): UIDRNode {
  const provenance = transactionId
    ? { ...node.provenance, lastModifiedByTransactionId: transactionId }
    : node.provenance;

  switch (operation.op) {
    case "set_text": {
      const slot = textSlot(node, operation.path);
      return {
        ...node,
        content: { ...node.content, [slot]: operation.value },
        provenance,
      };
    }
    case "set_class": {
      const value = normalizeClassName(operation.value);
      const hasTopLevelClass = node.className !== undefined;
      const hasStyleClass = typeof node.style?.className === "string";

      return {
        ...node,
        ...(hasTopLevelClass || !hasStyleClass ? { className: value } : {}),
        ...(hasStyleClass
          ? { style: { ...node.style, className: value } }
          : {}),
        provenance,
      };
    }
    case "set_prop": {
      const name = operation.name.trim();
      if (
        !isSafeRecordKey(name) ||
        !/^[A-Za-z_][A-Za-z0-9_.:-]*$/u.test(name)
      ) {
        throw new OperationApplicationError(
          "INVALID_PROP_NAME",
          `Property name "${operation.name}" is not allowed.`,
          operation,
        );
      }
      if (name === "data-uidr") {
        throw new OperationApplicationError(
          "IMMUTABLE_LOCATOR",
          "data-uidr is a stable locator and cannot be changed.",
          operation,
        );
      }
      if (!isJsonValue(operation.value)) {
        throw new OperationApplicationError(
          "INVALID_PROP_VALUE",
          `Property "${name}" must contain a JSON value.`,
          operation,
        );
      }
      const hasTopLevelProps = node.props !== undefined || !node.component;
      const previousAccent =
        name === "accent"
          ? typeof node.props?.accent === "string"
            ? node.props.accent
            : typeof node.component?.props?.accent === "string"
              ? node.component.props.accent
              : undefined
          : undefined;
      const nextAccent =
        name === "accent" && typeof operation.value === "string"
          ? operation.value
          : undefined;
      const nextStyle =
        previousAccent && nextAccent && node.style
          ? Object.fromEntries(
              Object.entries(node.style).map(([key, value]) => [
                key,
                typeof value === "string"
                  ? replaceAccent(value, previousAccent, nextAccent)
                  : value,
              ]),
            )
          : node.style;

      return {
        ...node,
        ...(hasTopLevelProps
          ? { props: { ...node.props, [name]: operation.value } }
          : {}),
        ...(node.component
          ? {
              component: {
                ...node.component,
                props: { ...node.component.props, [name]: operation.value },
              },
            }
          : {}),
        ...(previousAccent && nextAccent && node.className
          ? { className: replaceAccent(node.className, previousAccent, nextAccent) }
          : {}),
        ...(nextStyle ? { style: nextStyle } : {}),
        provenance,
      };
    }
    default: {
      const exhaustive: never = operation;
      throw new OperationApplicationError(
        "UNKNOWN_OPERATION",
        `Unknown operation "${String((exhaustive as { op?: unknown }).op)}".`,
      );
    }
  }
}

/** Applies UIDR-only atomic edits without changing the document revision. */
export function applyAtomicOperations(
  uidr: UIDRDocument,
  operations: readonly AtomicDesignOperation[],
  options: ApplyOperationsOptions = {},
): ApplyOperationsResult {
  if (options.scope) {
    const scopeResult = validateOperationScope(uidr, options.scope, operations);
    if (!scopeResult.valid) throw new ScopeValidationError(scopeResult);
  }

  const nodes = { ...uidr.nodes };
  const changedNodeIds = new Set<NodeId>();

  for (const operation of operations) {
    const currentNode = nodes[operation.target];
    if (!currentNode) {
      throw new OperationApplicationError(
        "NODE_NOT_FOUND",
        `Cannot apply ${operation.op}: node "${operation.target}" does not exist.`,
        operation,
      );
    }
    nodes[operation.target] = applyToNode(
      currentNode,
      operation,
      options.transactionId,
    );
    changedNodeIds.add(operation.target);
  }

  return {
    uidr: { ...uidr, nodes },
    changedNodeIds: [...changedNodeIds],
  };
}

export function applyAtomicOperation(
  uidr: UIDRDocument,
  operation: AtomicDesignOperation,
  options: ApplyOperationsOptions = {},
): ApplyOperationsResult {
  return applyAtomicOperations(uidr, [operation], options);
}

function stableHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function createNextRevision(
  currentVersion: VersionId,
  transactionId: string,
): VersionId {
  return `v_${stableHash(`${currentVersion}:${transactionId}`)}`;
}

function validatePartialApproval(transaction: DesignTransaction): void {
  if (transaction.status !== "partially_approved") return;
  if (!transaction.approval) {
    throw new TransactionApplicationError(
      "INVALID_PARTIAL_APPROVAL",
      "A partially approved transaction must include approval details.",
    );
  }

  const operationIds = transaction.operations.map((operation) => operation.id);
  if (operationIds.some((id) => !id)) {
    throw new TransactionApplicationError(
      "INVALID_PARTIAL_APPROVAL",
      "Every operation needs an id before partial approval.",
    );
  }

  const expected = new Set(operationIds as string[]);
  const approved = new Set(transaction.approval.approvedOperationIds);
  const rejected = new Set(transaction.approval.rejectedOperationIds);

  if (approved.size === 0) {
    throw new TransactionApplicationError(
      "INVALID_PARTIAL_APPROVAL",
      "Partial approval must approve at least one operation.",
    );
  }

  const unknownOrOverlapping = [...approved].some(
    (id) => !expected.has(id) || rejected.has(id),
  );
  const rejectedUnknown = [...rejected].some((id) => !expected.has(id));
  const accountedFor = [...expected].every(
    (id) => approved.has(id) || rejected.has(id),
  );

  if (unknownOrOverlapping || rejectedUnknown || !accountedFor) {
    throw new TransactionApplicationError(
      "INVALID_PARTIAL_APPROVAL",
      "Approval ids must be disjoint and account for every operation exactly once.",
    );
  }
}

export interface ApplyTransactionOptions {
  nextVersion?: VersionId;
}

export interface ApplyTransactionResult extends ApplyOperationsResult {
  transaction: DesignTransaction;
}

/**
 * Atomically validates and applies an approved transaction to authoritative
 * UIDR state. Any error is raised before the caller receives a changed state.
 */
export function applyTransaction(
  uidr: UIDRDocument,
  transaction: DesignTransaction,
  options: ApplyTransactionOptions = {},
): ApplyTransactionResult {
  if (transaction.baseVersion !== uidr.revision) {
    throw new TransactionApplicationError(
      "STALE_BASE_VERSION",
      `Transaction ${transaction.id} read ${transaction.baseVersion}, but current UIDR is ${uidr.revision}.`,
    );
  }

  if (
    transaction.status !== "approved" &&
    transaction.status !== "partially_approved"
  ) {
    throw new TransactionApplicationError(
      "INVALID_STATUS",
      `Transaction ${transaction.id} has status "${transaction.status}" and cannot be applied.`,
    );
  }

  if (transaction.operations.length === 0) {
    throw new TransactionApplicationError(
      "EMPTY_TRANSACTION",
      `Transaction ${transaction.id} has no operations.`,
    );
  }

  validatePartialApproval(transaction);

  const scopeResult = validateTransactionScope(uidr, transaction);
  if (!scopeResult.valid) throw new ScopeValidationError(scopeResult);

  const operations = getApprovedOperations(transaction);
  const applied = applyAtomicOperations(uidr, operations, {
    transactionId: transaction.id,
    scope: transaction.scope,
  });
  const nextVersion =
    options.nextVersion ?? createNextRevision(uidr.revision, transaction.id);

  if (!nextVersion.trim() || nextVersion === uidr.revision) {
    throw new TransactionApplicationError(
      "INVALID_NEXT_VERSION",
      "Applying a transaction must create a new, non-empty revision.",
    );
  }

  return {
    uidr: { ...applied.uidr, revision: nextVersion },
    changedNodeIds: applied.changedNodeIds,
    transaction: { ...transaction, status: "applied" },
  };
}
