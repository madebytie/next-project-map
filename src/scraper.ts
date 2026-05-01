import { Project, SourceFile } from "ts-morph";
import * as path from "path";
import * as fs from "fs";
import { ProjectMap, ProjectNode, ProjectEdge } from "./types";

/** Map of Next.js convention files to their node types */
const NEXTJS_FILE_TYPES: Record<string, ProjectNode['type']> = {
  'page': 'route',
  'layout': 'layout',
  'loading': 'loading',
  'error': 'error',
  'not-found': 'not-found',
  'route': 'api',
  'middleware': 'middleware',
};

export class Scraper {
  private project: Project;
  private projectPath: string;
  private srcPath: string;
  private appPath: string;
  private nodeMap: Map<string, ProjectNode> = new Map();
  private edges: ProjectEdge[] = [];

  constructor(projectPath: string) {
    this.projectPath = projectPath;
    this.srcPath = path.join(projectPath, 'src');
    this.appPath = path.join(projectPath, 'src/app');

    // Fallback: if there's no src/app, check for top-level app/
    if (!fs.existsSync(this.appPath)) {
      this.appPath = path.join(projectPath, 'app');
      this.srcPath = projectPath;
    }

    this.project = new Project({
      tsConfigFilePath: path.join(projectPath, 'tsconfig.json'),
    });
  }

  public scan(): ProjectMap {
    const sourceFiles = this.project.getSourceFiles();

    // ── Pass 1: Identify all nodes ──
    sourceFiles.forEach(file => this.identifyNode(file));

    // ── Pass 2: Trace imports and build edges ──
    sourceFiles.forEach(file => this.traceImports(file));

    // ── Pass 3: Build layout hierarchy edges ──
    this.buildLayoutHierarchy();

    const nodes = Array.from(this.nodeMap.values());

    return {
      projectName: path.basename(this.projectPath),
      scannedAt: new Date().toISOString(),
      nodes,
      edges: this.edges,
      stats: {
        totalRoutes: nodes.filter(n => n.type === 'route').length,
        totalComponents: nodes.filter(n => n.type === 'component').length,
        totalLayouts: nodes.filter(n => n.type === 'layout').length,
        totalApiRoutes: nodes.filter(n => n.type === 'api').length,
        clientComponents: nodes.filter(n => n.isClient).length,
        serverComponents: nodes.filter(n => !n.isClient).length,
      },
    };
  }

  /**
   * Pass 1: Identify what kind of node this file is.
   */
  private identifyNode(file: SourceFile): void {
    const filePath = file.getFilePath();
    const baseName = file.getBaseNameWithoutExtension();

    // Check if this is a Next.js convention file inside app/
    if (filePath.startsWith(this.appPath)) {
      const nodeType = NEXTJS_FILE_TYPES[baseName];
      if (nodeType) {
        const relativePath = path.relative(this.appPath, filePath);
        const routeSegment = path.dirname(relativePath);
        const routeName = routeSegment === '.' ? '/' : `/${routeSegment}`;

        this.nodeMap.set(filePath, {
          id: filePath,
          type: nodeType,
          name: nodeType === 'layout' ? `Layout: ${routeName}` : routeName,
          path: relativePath,
          isClient: this.isClientComponent(file),
          exports: this.getNamedExports(file),
          importCount: file.getImportDeclarations().length,
        });
        return;
      }
    }

    // Check if this is a component file inside src/components/
    const componentsPath = path.join(this.srcPath, 'components');
    if (filePath.startsWith(componentsPath) && (filePath.endsWith('.tsx') || filePath.endsWith('.jsx'))) {
      // Only register components that export something (skip pure CSS/util files)
      const exports = this.getNamedExports(file);
      if (exports.length > 0) {
        const relativePath = path.relative(this.srcPath, filePath);
        this.nodeMap.set(filePath, {
          id: filePath,
          type: 'component',
          name: baseName,
          path: relativePath,
          isClient: this.isClientComponent(file),
          exports,
          importCount: file.getImportDeclarations().length,
        });
      }
    }
  }

  /**
   * Pass 2: Follow imports from route/layout files to components.
   */
  private traceImports(file: SourceFile): void {
    const filePath = file.getFilePath();
    const sourceNode = this.nodeMap.get(filePath);

    // We only trace imports FROM route-level files (pages, layouts)
    if (!sourceNode || (sourceNode.type !== 'route' && sourceNode.type !== 'layout')) return;

    const importDeclarations = file.getImportDeclarations();

    importDeclarations.forEach(imp => {
      const moduleSpecifier = imp.getModuleSpecifierValue();

      // Skip node_modules / external packages
      if (!moduleSpecifier.startsWith('.') && !moduleSpecifier.startsWith('@/') && !moduleSpecifier.startsWith('~/')) {
        return;
      }

      // Resolve the import to an absolute path
      const resolvedPath = this.resolveImportPath(filePath, moduleSpecifier);
      if (!resolvedPath) return;

      const targetNode = this.nodeMap.get(resolvedPath);
      if (!targetNode) return;

      // Build the edge
      const edgeId = `${filePath}→${resolvedPath}`;
      // Avoid duplicate edges
      if (this.edges.find(e => e.id === edgeId)) return;

      const namedImports = imp.getNamedImports().map(n => n.getName());
      const defaultImport = imp.getDefaultImport()?.getText();
      const importNames = [...(defaultImport ? [defaultImport] : []), ...namedImports];

      this.edges.push({
        id: edgeId,
        source: filePath,
        target: resolvedPath,
        type: 'imports',
        label: importNames.length > 0 ? importNames.join(', ') : undefined,
      });
    });
  }

  /**
   * Pass 3: Build layout → route hierarchy edges.
   * In Next.js, a layout.tsx wraps all page.tsx files in the same directory and below.
   */
  private buildLayoutHierarchy(): void {
    const layouts = Array.from(this.nodeMap.values()).filter(n => n.type === 'layout');
    const routes = Array.from(this.nodeMap.values()).filter(n => n.type === 'route');

    layouts.forEach(layout => {
      const layoutDir = path.dirname(path.join(this.appPath, layout.path));

      // Find routes that are direct children of this layout's directory
      routes.forEach(route => {
        const routeDir = path.dirname(path.join(this.appPath, route.path));

        // A layout wraps a route if the route is inside the layout's directory
        if (routeDir.startsWith(layoutDir)) {
          // Check that no closer layout exists between them
          const hasCloserLayout = layouts.some(otherLayout => {
            if (otherLayout.id === layout.id) return false;
            const otherDir = path.dirname(path.join(this.appPath, otherLayout.path));
            return routeDir.startsWith(otherDir) && otherDir.startsWith(layoutDir) && otherDir !== layoutDir;
          });

          if (!hasCloserLayout) {
            const edgeId = `layout:${layout.id}→${route.id}`;
            this.edges.push({
              id: edgeId,
              source: layout.id,
              target: route.id,
              type: 'layout-wraps',
              label: 'wraps',
            });
          }
        }
      });
    });
  }

  /**
   * Resolve a module specifier to an absolute file path.
   */
  private resolveImportPath(fromFile: string, moduleSpecifier: string): string | null {
    let resolved: string;

    if (moduleSpecifier.startsWith('@/')) {
      // Handle @/ alias → src/
      resolved = path.join(this.srcPath, moduleSpecifier.slice(2));
    } else if (moduleSpecifier.startsWith('.')) {
      // Relative import
      resolved = path.resolve(path.dirname(fromFile), moduleSpecifier);
    } else {
      return null;
    }

    // Try common extensions
    const extensions = ['.tsx', '.ts', '.jsx', '.js'];
    for (const ext of extensions) {
      const withExt = resolved + ext;
      if (this.nodeMap.has(withExt)) return withExt;
    }

    // Try index files (e.g. @/components/ui → @/components/ui/index.tsx)
    for (const ext of extensions) {
      const indexPath = path.join(resolved, `index${ext}`);
      if (this.nodeMap.has(indexPath)) return indexPath;
    }

    // Try exact match
    if (this.nodeMap.has(resolved)) return resolved;

    return null;
  }

  private isClientComponent(file: SourceFile): boolean {
    const text = file.getFullText();
    return text.includes('"use client"') || text.includes("'use client'");
  }

  private getNamedExports(file: SourceFile): string[] {
    const exports: string[] = [];

    // Exported functions
    file.getFunctions().forEach(fn => {
      if (fn.isExported()) {
        exports.push(fn.getName() || 'default');
      }
    });

    // Exported variables (e.g. export const metadata)
    file.getVariableStatements().forEach(vs => {
      if (vs.isExported()) {
        vs.getDeclarations().forEach(d => {
          exports.push(d.getName());
        });
      }
    });

    return exports;
  }
}
