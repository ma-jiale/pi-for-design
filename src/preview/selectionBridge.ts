export type PreviewBreakpoint = "mobile" | "desktop";

type SelectionReason =
  | "click"
  | "clear"
  | "external"
  | "resize"
  | "scroll"
  | "render";

export interface RectSnapshot {
  x: number;
  y: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
  width: number;
  height: number;
  documentX: number;
  documentY: number;
}

export interface OverflowSnapshot {
  clientWidth: number;
  clientHeight: number;
  scrollWidth: number;
  scrollHeight: number;
  overflowX: string;
  overflowY: string;
  hasOverflowX: boolean;
  hasOverflowY: boolean;
}

export interface SelectedElementSnapshot {
  nodeId: string;
  tagName: string;
  role: string | null;
  rect: RectSnapshot;
  overflow: OverflowSnapshot;
}

export interface ViewportSnapshot {
  width: number;
  height: number;
  scrollX: number;
  scrollY: number;
  documentWidth: number;
  documentHeight: number;
  devicePixelRatio: number;
  visualViewport: {
    width: number;
    height: number;
    scale: number;
    offsetLeft: number;
    offsetTop: number;
  } | null;
  overflow: {
    x: number;
    y: number;
    hasHorizontalOverflow: boolean;
    hasVerticalOverflow: boolean;
  };
}

export interface PreviewSelectionMessage {
  type: "preview:selection";
  kind: "selection";
  source: "copperplate-preview";
  version: 1;
  frameId: string;
  revision: number;
  nodeIds: string[];
  elements: SelectedElementSnapshot[];
  rects: Record<string, RectSnapshot>;
  viewport: ViewportSnapshot;
  overflow: ViewportSnapshot["overflow"];
  breakpoint: PreviewBreakpoint;
  shiftKey: boolean;
  reason: SelectionReason;
  payload: {
    frameId: string;
    nodeIds: string[];
    elements: SelectedElementSnapshot[];
    viewport: ViewportSnapshot;
    breakpoint: PreviewBreakpoint;
  };
}

const UIDR_SELECTOR = "[data-uidr]";
const SELECTED_ATTRIBUTE = "data-preview-selected";
const HOVER_ATTRIBUTE = "data-preview-hover";
const PREVIEW_SOURCE = "copperplate-preview";
const MIN_PREVIEW_HEIGHT = 760;
const frameId = new URLSearchParams(window.location.search).get("frameId") ?? "preview";

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function getBreakpoint(): PreviewBreakpoint {
  return window.innerWidth <= 720 ? "mobile" : "desktop";
}

function getPreviewContentHeight(): number {
  const previewRoot = document.getElementById("preview-root");
  const pageRoot = previewRoot?.querySelector<HTMLElement>(UIDR_SELECTOR);
  const target = pageRoot ?? previewRoot;
  if (!target) return MIN_PREVIEW_HEIGHT;

  return Math.max(
    MIN_PREVIEW_HEIGHT,
    Math.ceil(target.getBoundingClientRect().height),
    target.offsetHeight,
    target.scrollHeight,
  );
}

function getViewportSnapshot(): ViewportSnapshot {
  const root = document.documentElement;
  const body = document.body;
  const documentWidth = Math.max(
    root.scrollWidth,
    root.offsetWidth,
    body?.scrollWidth ?? 0,
    body?.offsetWidth ?? 0,
  );
  const documentHeight = Math.max(
    root.scrollHeight,
    root.offsetHeight,
    body?.scrollHeight ?? 0,
    body?.offsetHeight ?? 0,
  );
  const overflowX = Math.max(0, documentWidth - window.innerWidth);
  const overflowY = Math.max(0, documentHeight - window.innerHeight);
  const visualViewport = window.visualViewport;

  return {
    width: window.innerWidth,
    height: window.innerHeight,
    scrollX: round(window.scrollX),
    scrollY: round(window.scrollY),
    documentWidth,
    documentHeight,
    devicePixelRatio: window.devicePixelRatio,
    visualViewport: visualViewport
      ? {
          width: round(visualViewport.width),
          height: round(visualViewport.height),
          scale: round(visualViewport.scale),
          offsetLeft: round(visualViewport.offsetLeft),
          offsetTop: round(visualViewport.offsetTop),
        }
      : null,
    overflow: {
      x: overflowX,
      y: overflowY,
      hasHorizontalOverflow: overflowX > 1,
      hasVerticalOverflow: overflowY > 1,
    },
  };
}

function getElementSnapshot(element: HTMLElement): SelectedElementSnapshot {
  const rect = element.getBoundingClientRect();
  const styles = window.getComputedStyle(element);
  const nodeId = element.dataset.uidr ?? "";

  return {
    nodeId,
    tagName: element.tagName.toLowerCase(),
    role: element.getAttribute("role"),
    rect: {
      x: round(rect.x),
      y: round(rect.y),
      top: round(rect.top),
      right: round(rect.right),
      bottom: round(rect.bottom),
      left: round(rect.left),
      width: round(rect.width),
      height: round(rect.height),
      documentX: round(rect.left + window.scrollX),
      documentY: round(rect.top + window.scrollY),
    },
    overflow: {
      clientWidth: element.clientWidth,
      clientHeight: element.clientHeight,
      scrollWidth: element.scrollWidth,
      scrollHeight: element.scrollHeight,
      overflowX: styles.overflowX,
      overflowY: styles.overflowY,
      hasOverflowX: element.scrollWidth > element.clientWidth + 1,
      hasOverflowY: element.scrollHeight > element.clientHeight + 1,
    },
  };
}

function extractNodeIds(message: Record<string, unknown>): string[] | null {
  const payload =
    message.payload && typeof message.payload === "object"
      ? (message.payload as Record<string, unknown>)
      : null;
  const selection =
    message.selection && typeof message.selection === "object"
      ? (message.selection as Record<string, unknown>)
      : null;
  const candidate =
    message.nodeIds ?? payload?.nodeIds ?? payload?.ids ?? selection?.nodeIds ?? message.ids;

  if (!Array.isArray(candidate)) {
    return null;
  }

  return [...new Set(candidate.filter((value): value is string => typeof value === "string"))];
}

function isInboundSelectionMessage(message: Record<string, unknown>): boolean {
  if (message.source === PREVIEW_SOURCE) {
    return false;
  }

  const type = message.type ?? message.kind;
  return (
    type === "selection" ||
    type === "canvas:selection" ||
    type === "parent:selection" ||
    type === "preview:set-selection" ||
    type === "preview:selection"
  );
}

function isInboundHoverMessage(message: Record<string, unknown>): boolean {
  if (message.source === PREVIEW_SOURCE) {
    return false;
  }

  const type = message.type ?? message.kind;
  return type === "preview:hover" || type === "hover";
}

export function installPreviewBridge(): () => void {
  let selectedNodeIds: string[] = [];
  let hoveredNodeIds: string[] = [];
  let revision = 0;
  let lastShiftKey = false;
  let animationFrame = 0;

  const getElementsByNodeIds = (nodeIds: string[]): HTMLElement[] => {
    const nodeIdSet = new Set(nodeIds);
    return Array.from(document.querySelectorAll<HTMLElement>(UIDR_SELECTOR)).filter((element) =>
      nodeIdSet.has(element.dataset.uidr ?? ""),
    );
  };

  const paintSelection = (): void => {
    const selectedSet = new Set(selectedNodeIds);
    const hoveredSet = new Set(hoveredNodeIds);
    document.querySelectorAll<HTMLElement>(UIDR_SELECTOR).forEach((element) => {
      const nodeId = element.dataset.uidr ?? "";
      if (selectedSet.has(nodeId)) {
        element.setAttribute(SELECTED_ATTRIBUTE, "true");
      } else {
        element.removeAttribute(SELECTED_ATTRIBUTE);
      }
      if (hoveredSet.has(nodeId)) {
        element.setAttribute(HOVER_ATTRIBUTE, "true");
      } else {
        element.removeAttribute(HOVER_ATTRIBUTE);
      }
    });
    document.documentElement.toggleAttribute("data-preview-has-selection", selectedSet.size > 0);
  };

  const postSelection = (reason: SelectionReason): void => {
    const elements = getElementsByNodeIds(selectedNodeIds).map(getElementSnapshot);
    const viewport = getViewportSnapshot();
    const rects = Object.fromEntries(elements.map((element) => [element.nodeId, element.rect]));
    const message: PreviewSelectionMessage = {
      type: "preview:selection",
      kind: "selection",
      source: PREVIEW_SOURCE,
      version: 1,
      frameId,
      revision: ++revision,
      nodeIds: [...selectedNodeIds],
      elements,
      rects,
      viewport,
      overflow: viewport.overflow,
      breakpoint: getBreakpoint(),
      shiftKey: lastShiftKey,
      reason,
      payload: {
        frameId,
        nodeIds: [...selectedNodeIds],
        elements,
        viewport,
        breakpoint: getBreakpoint(),
      },
    };

    window.parent.postMessage(message, "*");
  };

  const postGeometry = (reason: "resize" | "scroll" | "render"): void => {
    const viewport = getViewportSnapshot();
    window.parent.postMessage(
      {
        type: "preview:geometry",
        source: PREVIEW_SOURCE,
        version: 1,
        frameId,
        reason,
        contentHeight: getPreviewContentHeight(),
        viewport,
        overflow: viewport.overflow,
      },
      "*",
    );
  };

  const setSelection = (
    nodeIds: string[],
    reason: SelectionReason,
    notifyParent: boolean,
  ): void => {
    selectedNodeIds = [...new Set(nodeIds.filter(Boolean))];
    paintSelection();
    if (notifyParent) {
      postSelection(reason);
    }
  };

  const onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    const selectable = target?.closest<HTMLElement>(UIDR_SELECTOR) ?? null;

    if (!selectable) {
      if (!event.shiftKey) {
        lastShiftKey = false;
        setSelection([], "clear", true);
      }
      return;
    }

    if (target?.closest("a, button, input, select, textarea, label")) {
      event.preventDefault();
    }

    const nodeId = selectable.dataset.uidr;
    if (!nodeId) {
      return;
    }

    lastShiftKey = event.shiftKey;
    if (!event.shiftKey) {
      setSelection([nodeId], "click", true);
      return;
    }

    const nextSelection = selectedNodeIds.includes(nodeId)
      ? selectedNodeIds.filter((selectedNodeId) => selectedNodeId !== nodeId)
      : [...selectedNodeIds, nodeId];
    setSelection(nextSelection, "click", true);
  };

  const onMessage = (event: MessageEvent<unknown>): void => {
    if (event.source && event.source !== window.parent) {
      return;
    }
    if (!event.data || typeof event.data !== "object") {
      return;
    }

    const message = event.data as Record<string, unknown>;

    if (isInboundHoverMessage(message)) {
      hoveredNodeIds = extractNodeIds(message) ?? [];
      paintSelection();
      return;
    }

    if (!isInboundSelectionMessage(message)) {
      return;
    }

    const nodeIds = extractNodeIds(message);
    if (!nodeIds) {
      return;
    }

    lastShiftKey = false;
    setSelection(nodeIds, "external", false);
  };

  const scheduleGeometryMessage = (reason: "resize" | "scroll" | "render"): void => {
    window.cancelAnimationFrame(animationFrame);
    animationFrame = window.requestAnimationFrame(() => {
      paintSelection();
      postGeometry(reason);
      if (selectedNodeIds.length > 0) {
        postSelection(reason);
      }
    });
  };

  const onResize = (): void => scheduleGeometryMessage("resize");
  const onScroll = (): void => scheduleGeometryMessage("scroll");
  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    window.parent.postMessage(
      {
        type: "preview:wheel",
        source: PREVIEW_SOURCE,
        version: 1,
        frameId,
        clientX: event.clientX,
        clientY: event.clientY,
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        ctrlKey: event.ctrlKey,
      },
      "*",
    );
  };
  const mutationObserver = new MutationObserver(() => scheduleGeometryMessage("render"));
  const resizeObserver = new ResizeObserver(() => scheduleGeometryMessage("resize"));
  const previewRoot = document.getElementById("preview-root") ?? document.body;

  document.addEventListener("click", onClick, true);
  window.addEventListener("message", onMessage);
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("wheel", onWheel, { passive: false });
  mutationObserver.observe(previewRoot, {
    childList: true,
    attributes: true,
    attributeFilter: ["class", "style"],
    characterData: true,
    subtree: true,
  });
  resizeObserver.observe(previewRoot);

  window.requestAnimationFrame(() => {
    const viewport = getViewportSnapshot();
    window.parent.postMessage(
      {
        type: "preview:ready",
        source: PREVIEW_SOURCE,
        version: 1,
        frameId,
        breakpoint: getBreakpoint(),
        contentHeight: getPreviewContentHeight(),
        viewport,
        overflow: viewport.overflow,
      },
      "*",
    );
  });

  return () => {
    window.cancelAnimationFrame(animationFrame);
    mutationObserver.disconnect();
    resizeObserver.disconnect();
    document.removeEventListener("click", onClick, true);
    window.removeEventListener("message", onMessage);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("wheel", onWheel);
  };
}
