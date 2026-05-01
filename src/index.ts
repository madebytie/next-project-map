import { Scraper } from "./scraper";
import { ProjectMap } from "./types";
import * as path from "path";
import * as fs from "fs";
import http from "http";
import sirv from "sirv";

const COLORS = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  magenta: '\x1b[35m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  red: '\x1b[31m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
};

const ICONS: Record<string, string> = {
  route: '📍',
  layout: '🏗️ ',
  component: '🧩',
  api: '⚡',
  loading: '⏳',
  error: '❌',
  'not-found': '🔍',
  middleware: '🛡️ ',
};

function printBanner() {
  console.log(`
${COLORS.magenta}${COLORS.bold}  ┌─────────────────────────────────────┐${COLORS.reset}
${COLORS.magenta}${COLORS.bold}  │      NEXT PROJECT MAP  v1.0.0       │${COLORS.reset}
${COLORS.magenta}${COLORS.bold}  │         made by tie.                │${COLORS.reset}
${COLORS.magenta}${COLORS.bold}  └─────────────────────────────────────┘${COLORS.reset}
`);
}

function printStats(map: ProjectMap) {
  const { stats } = map;
  console.log(`${COLORS.bold}  Project:${COLORS.reset} ${map.projectName}`);
  console.log(`${COLORS.dim}  Scanned: ${map.scannedAt}${COLORS.reset}`);
  console.log();
  console.log(`${COLORS.bold}  ── Stats ──────────────────────────────${COLORS.reset}`);
  console.log(`  ${COLORS.cyan}Routes:${COLORS.reset}      ${stats.totalRoutes}`);
  console.log(`  ${COLORS.yellow}Layouts:${COLORS.reset}     ${stats.totalLayouts}`);
  console.log(`  ${COLORS.blue}Components:${COLORS.reset}  ${stats.totalComponents}`);
  console.log(`  ${COLORS.magenta}API Routes:${COLORS.reset}  ${stats.totalApiRoutes}`);
  console.log(`  ${COLORS.green}Server:${COLORS.reset}      ${stats.serverComponents}`);
  console.log(`  ${COLORS.cyan}Client:${COLORS.reset}      ${stats.clientComponents}`);
  console.log(`  ${COLORS.white}Connections:${COLORS.reset} ${map.edges.length}`);
  console.log();
}

function printNodes(map: ProjectMap) {
  console.log(`${COLORS.bold}  ── Route Map ──────────────────────────${COLORS.reset}`);

  // Group by type
  const routes = map.nodes.filter(n => n.type === 'route');
  const layouts = map.nodes.filter(n => n.type === 'layout');
  const components = map.nodes.filter(n => n.type === 'component');
  const apis = map.nodes.filter(n => n.type === 'api');

  if (layouts.length > 0) {
    console.log(`\n  ${COLORS.yellow}${COLORS.bold}Layouts${COLORS.reset}`);
    layouts.forEach(n => {
      const badge = n.isClient ? `${COLORS.cyan}CLIENT${COLORS.reset}` : `${COLORS.green}SERVER${COLORS.reset}`;
      console.log(`  ${ICONS.layout} ${n.name}  ${COLORS.dim}[${badge}${COLORS.dim}]${COLORS.reset}`);
    });
  }

  if (routes.length > 0) {
    console.log(`\n  ${COLORS.cyan}${COLORS.bold}Routes${COLORS.reset}`);
    routes.sort((a, b) => a.name.localeCompare(b.name));
    routes.forEach(n => {
      const badge = n.isClient ? `${COLORS.cyan}CLIENT${COLORS.reset}` : `${COLORS.green}SERVER${COLORS.reset}`;
      const exports = n.exports?.length ? `${COLORS.dim} exports: ${n.exports.join(', ')}${COLORS.reset}` : '';
      console.log(`  ${ICONS.route} ${n.name}  ${COLORS.dim}[${badge}${COLORS.dim}]${COLORS.reset}${exports}`);
    });
  }

  if (apis.length > 0) {
    console.log(`\n  ${COLORS.magenta}${COLORS.bold}API Routes${COLORS.reset}`);
    apis.forEach(n => {
      console.log(`  ${ICONS.api} ${n.name}  ${COLORS.dim}exports: ${n.exports?.join(', ') || 'none'}${COLORS.reset}`);
    });
  }

  if (components.length > 0) {
    console.log(`\n  ${COLORS.blue}${COLORS.bold}Components (${components.length})${COLORS.reset}`);
    components.sort((a, b) => a.name.localeCompare(b.name));
    components.forEach(n => {
      const badge = n.isClient ? `${COLORS.cyan}CLIENT${COLORS.reset}` : `${COLORS.green}SERVER${COLORS.reset}`;
      console.log(`  ${ICONS.component} ${n.name}  ${COLORS.dim}[${badge}${COLORS.dim}]${COLORS.reset}`);
    });
  }

  console.log();
}

function printEdges(map: ProjectMap) {
  const importEdges = map.edges.filter(e => e.type === 'imports');
  const layoutEdges = map.edges.filter(e => e.type === 'layout-wraps');

  if (layoutEdges.length > 0) {
    console.log(`${COLORS.bold}  ── Layout Hierarchy ───────────────────${COLORS.reset}`);
    layoutEdges.forEach(e => {
      const sourceNode = map.nodes.find(n => n.id === e.source);
      const targetNode = map.nodes.find(n => n.id === e.target);
      if (!sourceNode || !targetNode) return;
      console.log(`  ${COLORS.yellow}${sourceNode.name}${COLORS.reset} ${COLORS.dim}─── wraps ───▶${COLORS.reset} ${COLORS.cyan}${targetNode.name}${COLORS.reset}`);
    });
    console.log();
  }

  if (importEdges.length > 0) {
    console.log(`${COLORS.bold}  ── Import Connections ─────────────────${COLORS.reset}`);
    importEdges.forEach(e => {
      const sourceNode = map.nodes.find(n => n.id === e.source);
      const targetNode = map.nodes.find(n => n.id === e.target);
      if (!sourceNode || !targetNode) return;
      const label = e.label ? ` ${COLORS.dim}(${e.label})${COLORS.reset}` : '';
      console.log(`  ${COLORS.cyan}${sourceNode.name}${COLORS.reset} ${COLORS.dim}──▶${COLORS.reset} ${COLORS.blue}${targetNode.name}${COLORS.reset}${label}`);
    });
    console.log();
  }
}

async function main() {
  const targetPath = process.argv[2] || process.cwd();
  const absolutePath = path.resolve(targetPath);
  const shouldExport = process.argv.includes('--export');

  printBanner();

  try {
    const scraper = new Scraper(absolutePath);
    const map = scraper.scan();

    printStats(map);
    printNodes(map);
    printEdges(map);

    // Export JSON if --export flag is passed
    if (shouldExport) {
      const outputPath = path.join(absolutePath, 'project-map-data.json');
      fs.writeFileSync(outputPath, JSON.stringify(map, null, 2));
      console.log(`${COLORS.green}${COLORS.bold}  ✓ Exported map to:${COLORS.reset} ${outputPath}\n`);
    }

    // --- Dashboard Launch ---
    const uiDistPath = path.join(__dirname, '../ui/dist');
    if (!fs.existsSync(uiDistPath)) {
      console.error(`\n${COLORS.red}  Error: UI dist folder not found at ${uiDistPath}.${COLORS.reset}`);
      console.log(`  Please run 'npm run build' in the project root first.`);
      process.exit(1);
    }

    // Write data to the UI dist folder for the dashboard to consume
    fs.writeFileSync(path.join(uiDistPath, 'project-map-data.json'), JSON.stringify(map, null, 2));

    const PORT = 3000;
    const assets = sirv(uiDistPath, { dev: true, single: true });
    
    const server = http.createServer((req, res) => {
      assets(req, res);
    });

    server.listen(PORT, async () => {
      const url = `http://localhost:${PORT}`;
      console.log(`${COLORS.magenta}${COLORS.bold}  ── Dashboard ──────────────────────────${COLORS.reset}`);
      console.log(`  ${COLORS.green}✓ Server running at:${COLORS.reset} ${url}`);
      console.log(`  ${COLORS.dim}  Opening browser...${COLORS.reset}\n`);
      
      const { default: open } = await (eval('import("open")') as Promise<any>);
      await open(url);
    });

  } catch (error) {
    console.error(`\n${COLORS.red}  Error during mapping:${COLORS.reset}`, error);
    process.exit(1);
  }
}

main();
