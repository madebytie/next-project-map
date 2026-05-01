export interface ProjectNode {
  id: string;
  type: string;
  name: string;
  path: string;
  isClient?: boolean;
  exports?: string[];
  importCount?: number;
  metadata?: Record<string, any>;
}

export interface ProjectEdge {
  id: string;
  source: string;
  target: string;
  type: 'imports' | 'layout-wraps' | 'middleware';
  label?: string;
}

export interface ProjectMap {
  projectName: string;
  scannedAt: string;
  nodes: ProjectNode[];
  edges: ProjectEdge[];
  stats: {
    totalRoutes: number;
    totalComponents: number;
    totalLayouts: number;
    totalApiRoutes: number;
    clientComponents: number;
    serverComponents: number;
  };
}

/** Data shape passed into React Flow custom nodes */
export interface CartographerNodeData {
  label: string;
  nodeType: string;
  isClient?: boolean;
  exports?: string[];
  filePath: string;
  importCount?: number;
  metadata?: Record<string, any>;
  [key: string]: unknown;
}
