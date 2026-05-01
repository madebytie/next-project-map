export interface ProjectNode {
  id: string;
  type: 'route' | 'component' | 'layout' | 'api' | 'middleware' | 'loading' | 'error' | 'not-found';
  name: string;
  path: string;
  isClient?: boolean;
  /** Named exports found in the file (e.g. generateMetadata, generateStaticParams) */
  exports?: string[];
  /** Number of components this file imports */
  importCount?: number;
  metadata?: Record<string, any>;
}

export interface ProjectEdge {
  id: string;
  source: string;
  target: string;
  /** The type of relationship */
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
