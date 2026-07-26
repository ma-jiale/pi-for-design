import type { JsonValue, NodeId, VersionId } from "./uidr";

export type DesignIntent =
  | "reduce_crowding"
  | "increase_emphasis"
  | "change_copy"
  | "custom";

export type DesignTransactionStatus =
  | "proposed"
  | "approved"
  | "partially_approved"
  | "rejected"
  | "applied"
  | "rolled_back";

export interface AtomicOperationBase {
  /** Stable when present; required for operation-level partial approval. */
  id?: string;
  target: NodeId;
}

export interface SetTextOperation extends AtomicOperationBase {
  op: "set_text";
  /** Content slot, defaults to `text`; `content.text` is also accepted. */
  path?: string;
  value: string;
}

export interface SetClassOperation extends AtomicOperationBase {
  op: "set_class";
  value: string;
}

export interface SetPropOperation extends AtomicOperationBase {
  op: "set_prop";
  name: string;
  value: JsonValue;
}

export type AtomicDesignOperation =
  | SetTextOperation
  | SetClassOperation
  | SetPropOperation;

export interface TransactionApproval {
  approvedOperationIds: string[];
  rejectedOperationIds: string[];
}

export interface DesignTransaction {
  id: string;
  /** Snapshot the planner read. A mismatch makes execution fail as stale. */
  baseVersion: VersionId;
  intent: DesignIntent;
  prompt: string;
  /** Scope roots; every descendant of a root is also in scope. */
  scope: NodeId[];
  restatement: string;
  operations: AtomicDesignOperation[];
  acceptance: string[];
  status: DesignTransactionStatus;
  /** Present when status is partially_approved. */
  approval?: TransactionApproval;
}

const STATUS_TRANSITIONS: Readonly<
  Record<DesignTransactionStatus, readonly DesignTransactionStatus[]>
> = {
  proposed: ["approved", "partially_approved", "rejected"],
  approved: ["applied", "rejected"],
  partially_approved: ["applied", "rejected"],
  rejected: [],
  applied: ["rolled_back"],
  rolled_back: [],
};

export function canTransitionTransactionStatus(
  from: DesignTransactionStatus,
  to: DesignTransactionStatus,
): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}

export function transitionTransactionStatus(
  transaction: DesignTransaction,
  status: DesignTransactionStatus,
): DesignTransaction {
  if (!canTransitionTransactionStatus(transaction.status, status)) {
    throw new Error(
      `Invalid transaction status transition: ${transaction.status} -> ${status}.`,
    );
  }
  return { ...transaction, status };
}

export function getApprovedOperations(
  transaction: DesignTransaction,
): AtomicDesignOperation[] {
  if (transaction.status === "approved") {
    return [...transaction.operations];
  }

  if (transaction.status !== "partially_approved") {
    return [];
  }

  const approvedIds = new Set(
    transaction.approval?.approvedOperationIds ?? [],
  );
  return transaction.operations.filter(
    (operation) => operation.id && approvedIds.has(operation.id),
  );
}
