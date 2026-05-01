import type { Node, Edge } from '@xyflow/react';
import type { ProjectMap, CartographerNodeData } from './types';

const NODE_WIDTH = 260;
const NODE_HEIGHT = 110;

/**
 * Build a vertical tree layout grouped by route segments.
 * 
 * Structure:
 *   Layout (root)
 *       |
 *   ┌───┼───┬───┬───┐
 *   Pages  Services  Labs  Work
 *              |            |
 *           children     children
 *       
 *   ─── Shared Components ───
 *   
 *   ─── API Routes ───
 */
export function buildFlowGraph(map: ProjectMap): { nodes: Node[]; edges: Edge[] } {
  const flowNodes: Node[] = [];
  const flowEdges: Edge[] = [];

  const routeNodes = map.nodes.filter(n => n.type === 'route');
  const layoutNodes = map.nodes.filter(n => n.type === 'layout');
  const componentNodes = map.nodes.filter(n => n.type === 'component');
  const apiNodes = map.nodes.filter(n => n.type === 'api');

  // ── Settings ──
  const COL_GAP = 360;        // horizontal space between nodes
  const ROW_GAP = 220;        // vertical space between depth levels
  const GROUP_GAP = 200;      // extra horizontal gap between route groups  
  const SECTION_GAP = 450;    // vertical gap between major sections (routes → components)

  // ── Group routes by top-level segment ──
  const routeGroups = new Map<string, typeof routeNodes>();
  routeNodes.forEach(n => {
    const segments = n.name.split('/').filter(Boolean);
    const group = segments.length > 0 ? segments[0] : '_root';
    if (!routeGroups.has(group)) routeGroups.set(group, []);
    routeGroups.get(group)!.push(n);
  });

  // Define a nice group order
  const groupOrder = ['_root', 'about', 'contact', 'get-started', 'start', 'love', 'privacy',
    'test-page', 'admin', 'labs', 'services', 'ventures', 'work'];
  
  const sortedGroupKeys = Array.from(routeGroups.keys()).sort((a, b) => {
    const ai = groupOrder.indexOf(a);
    const bi = groupOrder.indexOf(b);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.localeCompare(b);
  });

  // ── TIER 0: Root Layout ──
  const layoutY = 0;
  // We'll position it after we know the total width

  // ── TIER 1+: Route groups ──
  let groupX = 0;
  let maxRouteY = 0;
  const groupPositions: { groupName: string; startX: number; endX: number; centerX: number }[] = [];

  sortedGroupKeys.forEach(groupName => {
    const routes = routeGroups.get(groupName)!;

    // Separate top-level routes from nested routes
    const topLevel = routes.filter(r => {
      const depth = r.name.split('/').filter(Boolean).length;
      return depth <= 1;
    });
    const nested = routes.filter(r => {
      const depth = r.name.split('/').filter(Boolean).length;
      return depth > 1;
    });

    // Sort nested alphabetically
    nested.sort((a, b) => a.name.localeCompare(b.name));

    const groupStartX = groupX;

    // Place top-level routes for this group
    topLevel.forEach((n, i) => {
      const x = groupX + i * COL_GAP;
      const y = ROW_GAP; // Tier 1

      flowNodes.push(makeFlowNode(n, x, y));
    });

    // Place nested routes below in a grid (max 4 columns per group)
    if (nested.length > 0) {
      const nestedCols = Math.min(nested.length, 4);
      const nestedStartX = groupX;

      nested.forEach((n, i) => {
        const col = i % nestedCols;
        const row = Math.floor(i / nestedCols);
        const x = nestedStartX + col * COL_GAP;
        const y = ROW_GAP * 2 + row * ROW_GAP; // Tier 2+

        flowNodes.push(makeFlowNode(n, x, y));
        maxRouteY = Math.max(maxRouteY, y);
      });

      // Group width = max of top-level width or nested grid width
      const topWidth = topLevel.length * COL_GAP;
      const nestedWidth = nestedCols * COL_GAP;
      groupX += Math.max(topWidth, nestedWidth) + GROUP_GAP;
    } else {
      groupX += topLevel.length * COL_GAP + GROUP_GAP;
      maxRouteY = Math.max(maxRouteY, ROW_GAP);
    }

    const groupEndX = groupX - GROUP_GAP;
    groupPositions.push({
      groupName,
      startX: groupStartX,
      endX: groupEndX,
      centerX: (groupStartX + groupEndX) / 2,
    });
  });

  const totalWidth = groupX - GROUP_GAP;

  // ── Position root layout centered above everything ──
  layoutNodes.forEach(n => {
    flowNodes.push(makeFlowNode(n, totalWidth / 2 - NODE_WIDTH / 2, layoutY));
  });

  // ── TIER: Components (below routes) ──
  // Find which components are used and how often
  const componentUsage = new Map<string, number>();
  map.edges.forEach(e => {
    if (e.type === 'imports') {
      componentUsage.set(e.target, (componentUsage.get(e.target) || 0) + 1);
    }
  });

  const activeComponents = componentNodes
    .filter(c => componentUsage.has(c.id))
    .sort((a, b) => (componentUsage.get(b.id) || 0) - (componentUsage.get(a.id) || 0));

  const componentBaseY = maxRouteY + SECTION_GAP;
  const COMP_COLS = Math.min(Math.ceil(Math.sqrt(activeComponents.length) * 1.6), 10);
  const compGridWidth = COMP_COLS * COL_GAP;
  const compStartX = (totalWidth - compGridWidth) / 2;

  activeComponents.forEach((n, i) => {
    const col = i % COMP_COLS;
    const row = Math.floor(i / COMP_COLS);
    const x = compStartX + col * COL_GAP;
    const y = componentBaseY + row * ROW_GAP;

    flowNodes.push(makeFlowNode(n, x, y));
  });

  const maxComponentY = activeComponents.length > 0
    ? componentBaseY + Math.floor((activeComponents.length - 1) / COMP_COLS) * ROW_GAP
    : componentBaseY;

  // ── TIER: API Routes (below components) ──
  const apiBaseY = maxComponentY + SECTION_GAP;
  const apiCols = Math.min(apiNodes.length, 5);
  const apiGridWidth = apiCols * COL_GAP;
  const apiStartX = (totalWidth - apiGridWidth) / 2;

  apiNodes.forEach((n, i) => {
    const col = i % apiCols;
    const row = Math.floor(i / apiCols);
    flowNodes.push(makeFlowNode(n, apiStartX + col * COL_GAP, apiBaseY + row * ROW_GAP));
  });

  // ── Build edges ──
  const flowNodeIds = new Set(flowNodes.map(n => n.id));

  map.edges.forEach(e => {
    if (!flowNodeIds.has(e.source) || !flowNodeIds.has(e.target)) return;

    const isLayoutEdge = e.type === 'layout-wraps';
    const isImport = e.type === 'imports';

    flowEdges.push({
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      animated: isLayoutEdge,
      style: {
        stroke: isLayoutEdge
          ? '#a78bfa44'
          : isImport
            ? '#ffffff12'
            : '#ffffff08',
        strokeWidth: isLayoutEdge ? 1.5 : 1,
        strokeDasharray: isLayoutEdge ? '6 4' : undefined,
      },
    });
  });

  return { nodes: flowNodes, edges: flowEdges };
}

function makeFlowNode(n: { id: string; type: string; name: string; path: string; isClient?: boolean; exports?: string[] }, x: number, y: number): Node {
  return {
    id: n.id,
    type: 'cartographer',
    position: { x, y },
    data: {
      label: n.name,
      nodeType: n.type,
      isClient: n.isClient,
      exports: n.exports,
      filePath: n.path,
    } as CartographerNodeData,
  };
}
