export const UIDR_VERSION = "0.1" as const;

export type UIDRVersion = typeof UIDR_VERSION;
export type NodeId = string;
export type PageId = string;
export type VersionId = string;
export type BreakpointId = "mobile" | "desktop" | (string & {});

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };

export type UIDRNodeRole =
  | "page"
  | "navbar"
  | "hero"
  | "section"
  | "container"
  | "stack"
  | "grid"
  | "card"
  | "form"
  | "text"
  | "heading"
  | "image"
  | "button"
  | "link"
  | "footer"
  | (string & {});

export interface UIDRLayout {
  mode?: "block" | "flex" | "grid";
  direction?: "row" | "col";
  align?: "start" | "center" | "end" | "stretch" | "baseline";
  justify?:
    | "start"
    | "center"
    | "end"
    | "between"
    | "around"
    | "evenly";
  wrap?: "nowrap" | "wrap";
  gap?: string;
  columns?: number | string;
}

export interface UIDRNodeOverride {
  layout?: Partial<UIDRLayout>;
  content?: Record<string, JsonValue>;
  style?: Record<string, JsonValue>;
  className?: string;
  props?: Record<string, JsonValue>;
  children?: NodeId[];
  reorder?: NodeId[];
  order?: number;
  hidden?: boolean;
}

export interface UIDRProvenance {
  createdBy: "ai" | "user" | "system";
  transactionId?: string;
  lastModifiedByTransactionId?: string;
  sourcePrompt?: string;
}

/**
 * UIDR is Copperplate's authoritative design state. Generated source and DOM
 * are projections of this document, never competing sources of truth.
 */
export interface UIDRNode {
  id: NodeId;
  role: UIDRNodeRole;
  name?: string;
  tag?: string;
  children: NodeId[];
  layout?: UIDRLayout;
  overrides?: Partial<Record<BreakpointId, UIDRNodeOverride>>;
  content?: Record<string, JsonValue>;
  style?: Record<string, JsonValue>;
  className?: string;
  props?: Record<string, JsonValue>;
  component?: {
    name: string;
    props?: Record<string, JsonValue>;
  };
  source?: Record<string, JsonValue>;
  provenance: UIDRProvenance;
}

export interface UIDRPage {
  id: PageId;
  name?: string;
  route: string;
  root: NodeId;
}

export interface UIDRBreakpoint {
  id: BreakpointId;
  label: string;
  width: number;
}

export interface UIDRBreakpointRule {
  label?: string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
}

export type UIDRBreakpoints =
  | UIDRBreakpoint[]
  | Record<BreakpointId, UIDRBreakpointRule>;

export interface UIDRDocument {
  /** UIDR schema version. */
  version: UIDRVersion;
  /** Design snapshot/version read by a transaction's baseVersion field. */
  revision: VersionId;
  projectId?: string;
  name?: string;
  pages: UIDRPage[];
  nodes: Record<NodeId, UIDRNode>;
  tokens: Record<string, string | number>;
  breakpoints?: UIDRBreakpoints;
  provenance?: Record<string, JsonValue>;
}

export function isUIDRDocument(value: unknown): value is UIDRDocument {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Partial<UIDRDocument>;
  return (
    candidate.version === UIDR_VERSION &&
    typeof candidate.revision === "string" &&
    Array.isArray(candidate.pages) &&
    Boolean(candidate.nodes) &&
    typeof candidate.nodes === "object" &&
    Boolean(candidate.tokens) &&
    typeof candidate.tokens === "object" &&
    (candidate.projectId === undefined ||
      typeof candidate.projectId === "string") &&
    (candidate.name === undefined || typeof candidate.name === "string") &&
    (candidate.breakpoints === undefined ||
      (typeof candidate.breakpoints === "object" &&
        candidate.breakpoints !== null))
  );
}
