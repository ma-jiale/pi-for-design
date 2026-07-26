import type { NodeId, UIDRDocument, UIDRNode } from "./uidr";

export type UIDRTreeErrorCode =
  | "NODE_NOT_FOUND"
  | "MISSING_CHILD"
  | "CYCLE_DETECTED"
  | "MULTIPLE_PARENTS";

export class UIDRTreeError extends Error {
  constructor(
    public readonly code: UIDRTreeErrorCode,
    message: string,
    public readonly nodeId?: NodeId,
  ) {
    super(message);
    this.name = "UIDRTreeError";
  }
}

export interface UIDRTraversalEntry {
  id: NodeId;
  node: UIDRNode;
  parentId: NodeId | null;
  depth: number;
}

export function requireNode(uidr: UIDRDocument, nodeId: NodeId): UIDRNode {
  const node = uidr.nodes[nodeId];
  if (!node) {
    throw new UIDRTreeError(
      "NODE_NOT_FOUND",
      `UIDR node "${nodeId}" does not exist.`,
      nodeId,
    );
  }
  return node;
}

/** Returns a stable, pre-order traversal of a UIDR subtree. */
export function traverseSubtree(
  uidr: UIDRDocument,
  rootId: NodeId,
): UIDRTraversalEntry[] {
  requireNode(uidr, rootId);

  const result: UIDRTraversalEntry[] = [];
  const visited = new Set<NodeId>();
  const visiting = new Set<NodeId>();

  const visit = (nodeId: NodeId, parentId: NodeId | null, depth: number) => {
    if (visiting.has(nodeId)) {
      throw new UIDRTreeError(
        "CYCLE_DETECTED",
        `UIDR contains a cycle through node "${nodeId}".`,
        nodeId,
      );
    }

    // A valid UIDR is a tree. Avoid visiting a shared node twice while the
    // parent-map validator remains responsible for reporting that invariant.
    if (visited.has(nodeId)) return;

    const node = uidr.nodes[nodeId];
    if (!node) {
      throw new UIDRTreeError(
        "MISSING_CHILD",
        `Node "${parentId ?? rootId}" references missing child "${nodeId}".`,
        nodeId,
      );
    }

    visiting.add(nodeId);
    visited.add(nodeId);
    result.push({ id: nodeId, node, parentId, depth });

    for (const childId of node.children) {
      visit(childId, nodeId, depth + 1);
    }

    visiting.delete(nodeId);
  };

  visit(rootId, null, 0);
  return result;
}

export interface DescendantOptions {
  includeSelf?: boolean;
}

export function collectDescendantIds(
  uidr: UIDRDocument,
  rootId: NodeId,
  options: DescendantOptions = {},
): Set<NodeId> {
  const entries = traverseSubtree(uidr, rootId);
  const startIndex = options.includeSelf ? 0 : 1;
  return new Set(entries.slice(startIndex).map((entry) => entry.id));
}

export function buildParentMap(uidr: UIDRDocument): Map<NodeId, NodeId> {
  const parents = new Map<NodeId, NodeId>();

  for (const node of Object.values(uidr.nodes)) {
    for (const childId of node.children) {
      if (!uidr.nodes[childId]) {
        throw new UIDRTreeError(
          "MISSING_CHILD",
          `Node "${node.id}" references missing child "${childId}".`,
          childId,
        );
      }

      const existingParent = parents.get(childId);
      if (existingParent && existingParent !== node.id) {
        throw new UIDRTreeError(
          "MULTIPLE_PARENTS",
          `Node "${childId}" has multiple parents: "${existingParent}" and "${node.id}".`,
          childId,
        );
      }
      parents.set(childId, node.id);
    }
  }

  return parents;
}

function ancestorChain(
  uidr: UIDRDocument,
  parents: ReadonlyMap<NodeId, NodeId>,
  nodeId: NodeId,
): NodeId[] {
  requireNode(uidr, nodeId);

  const chain: NodeId[] = [];
  const seen = new Set<NodeId>();
  let cursor: NodeId | undefined = nodeId;

  while (cursor) {
    if (seen.has(cursor)) {
      throw new UIDRTreeError(
        "CYCLE_DETECTED",
        `UIDR contains a parent cycle through node "${cursor}".`,
        cursor,
      );
    }
    seen.add(cursor);
    chain.push(cursor);
    cursor = parents.get(cursor);
  }

  return chain;
}

/**
 * Finds the lowest node containing every selected node. The selected node
 * itself participates in ancestry, so selecting a parent and its child returns
 * the parent. Nodes from unrelated page trees return null.
 */
export function findCommonParent(
  uidr: UIDRDocument,
  selectedNodeIds: readonly NodeId[],
): NodeId | null {
  const uniqueIds = [...new Set(selectedNodeIds)];
  if (uniqueIds.length === 0) return null;

  const parents = buildParentMap(uidr);
  const chains = uniqueIds.map((nodeId) =>
    ancestorChain(uidr, parents, nodeId),
  );
  const remainingAncestorSets = chains
    .slice(1)
    .map((chain) => new Set(chain));

  return (
    chains[0].find((candidate) =>
      remainingAncestorSets.every((ancestors) => ancestors.has(candidate)),
    ) ?? null
  );
}

export const findLowestCommonAncestor = findCommonParent;
