import type { AtomicDesignOperation, DesignTransaction } from "./transaction";
import { collectDescendantIds } from "./tree";
import type { NodeId, UIDRDocument } from "./uidr";

export type ScopeViolationCode =
  | "EMPTY_SCOPE"
  | "UNKNOWN_SCOPE_NODE"
  | "UNKNOWN_TARGET_NODE"
  | "TARGET_OUTSIDE_SCOPE";

export interface ScopeViolation {
  code: ScopeViolationCode;
  message: string;
  nodeId?: NodeId;
  operationIndex?: number;
}

export interface ScopeValidationResult {
  valid: boolean;
  allowedNodeIds: Set<NodeId>;
  violations: ScopeViolation[];
}

/** Expands scope roots to the exact set an execution tool may mutate. */
export function expandScope(
  uidr: UIDRDocument,
  scope: readonly NodeId[],
): ScopeValidationResult {
  const allowedNodeIds = new Set<NodeId>();
  const violations: ScopeViolation[] = [];

  if (scope.length === 0) {
    violations.push({
      code: "EMPTY_SCOPE",
      message: "A design transaction must declare at least one scope root.",
    });
  }

  for (const scopeRoot of new Set(scope)) {
    if (!uidr.nodes[scopeRoot]) {
      violations.push({
        code: "UNKNOWN_SCOPE_NODE",
        nodeId: scopeRoot,
        message: `Scope root "${scopeRoot}" does not exist.`,
      });
      continue;
    }

    const subtree = collectDescendantIds(uidr, scopeRoot, {
      includeSelf: true,
    });
    for (const nodeId of subtree) allowedNodeIds.add(nodeId);
  }

  return {
    valid: violations.length === 0,
    allowedNodeIds,
    violations,
  };
}

export function validateOperationScope(
  uidr: UIDRDocument,
  scope: readonly NodeId[],
  operations: readonly AtomicDesignOperation[],
): ScopeValidationResult {
  const expanded = expandScope(uidr, scope);
  const violations = [...expanded.violations];

  operations.forEach((operation, operationIndex) => {
    if (!uidr.nodes[operation.target]) {
      violations.push({
        code: "UNKNOWN_TARGET_NODE",
        nodeId: operation.target,
        operationIndex,
        message: `Operation ${operationIndex} targets missing node "${operation.target}".`,
      });
      return;
    }

    if (!expanded.allowedNodeIds.has(operation.target)) {
      violations.push({
        code: "TARGET_OUTSIDE_SCOPE",
        nodeId: operation.target,
        operationIndex,
        message: `Operation ${operationIndex} targets "${operation.target}" outside the declared scope.`,
      });
    }
  });

  return {
    valid: violations.length === 0,
    allowedNodeIds: expanded.allowedNodeIds,
    violations,
  };
}

export function validateTransactionScope(
  uidr: UIDRDocument,
  transaction: Pick<DesignTransaction, "scope" | "operations">,
): ScopeValidationResult {
  return validateOperationScope(uidr, transaction.scope, transaction.operations);
}

export class ScopeValidationError extends Error {
  constructor(public readonly result: ScopeValidationResult) {
    super(result.violations.map((violation) => violation.message).join(" "));
    this.name = "ScopeValidationError";
  }
}

export function assertTransactionScope(
  uidr: UIDRDocument,
  transaction: Pick<DesignTransaction, "scope" | "operations">,
): void {
  const result = validateTransactionScope(uidr, transaction);
  if (!result.valid) throw new ScopeValidationError(result);
}
