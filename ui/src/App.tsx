import { useState, useCallback, useMemo } from 'react';
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { CartographerNode } from './components/CartographerNode';
import { buildFlowGraph } from './layout';
import type { ProjectMap, CartographerNodeData } from './types';

// import mapData from './data/cartographer-map.json';

const nodeTypes = {
  cartographer: CartographerNode,
};

function App() {
  const [projectMap, setProjectMap] = useState<ProjectMap | null>(null);
  const [error, setError] = useState<string | null>(null);

  useState(() => {
    fetch('/project-map-data.json')
      .then(res => res.json())
      .then(data => setProjectMap(data))
      .catch(err => {
        console.error('Failed to load map data:', err);
        setError('Failed to load project map data. Make sure the CLI is running.');
      });
  });

  const { nodes: initialNodes, edges: initialEdges } = useMemo(
    () => projectMap ? buildFlowGraph(projectMap) : { nodes: [], edges: [] },
    [projectMap]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Interaction state
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const toggleTheme = useCallback(() => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    document.documentElement.classList.toggle('light-mode', newTheme === 'light');
  }, [theme]);

  // Filter state
  const [showComponents, setShowComponents] = useState(true);
  const [showEdges, setShowEdges] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Derive highlighted nodes/edges
  const highlightedEdgeIds = useMemo(() => {
    const activeId = hoveredNodeId || selectedNodeId;
    if (!activeId && !searchQuery) return new Set<string>();
    
    if (searchQuery) {
      const matchingNodeIds = new Set(nodes
        .filter(n => (n.data as CartographerNodeData).label.toLowerCase().includes(searchQuery.toLowerCase()))
        .map(n => n.id));
      
      const matchingEdges = edges.filter(e => matchingNodeIds.has(e.source) || matchingNodeIds.has(e.target));
      return new Set(matchingEdges.map(e => e.id));
    }

    const activeEdges = edges.filter(e => e.source === activeId || e.target === activeId);
    return new Set(activeEdges.map(e => e.id));
  }, [edges, nodes, hoveredNodeId, selectedNodeId, searchQuery]);

  const highlightedNodeIds = useMemo(() => {
    const activeId = hoveredNodeId || selectedNodeId;
    
    if (searchQuery) {
      return new Set(nodes
        .filter(n => (n.data as CartographerNodeData).label.toLowerCase().includes(searchQuery.toLowerCase()))
        .map(n => n.id));
    }

    if (!activeId) return new Set<string>();
    
    const neighbors = edges
      .filter(e => e.source === activeId || e.target === activeId)
      .map(e => (e.source === activeId ? e.target : e.source));
    
    return new Set([activeId, ...neighbors]);
  }, [edges, nodes, hoveredNodeId, selectedNodeId, searchQuery]);

  const filteredNodes = useMemo(() => {
    let result = nodes;
    if (!showComponents) {
      result = result.filter(n => (n.data as CartographerNodeData).nodeType !== 'component');
    }
    
    const hasActiveSearchOrSelection = highlightedNodeIds.size > 0 || searchQuery.length > 0;

    return result.map(n => ({
      ...n,
      data: {
        ...n.data,
        isHighlighted: !hasActiveSearchOrSelection || highlightedNodeIds.has(n.id),
        isDimmed: hasActiveSearchOrSelection && !highlightedNodeIds.has(n.id),
        isSelected: selectedNodeId === n.id,
      }
    }));
  }, [nodes, showComponents, highlightedNodeIds, selectedNodeId, searchQuery]);

  const filteredEdges = useMemo(() => {
    if (!showEdges) return [];
    const nodeIds = new Set(filteredNodes.map(n => n.id));
    const hasActiveSearchOrSelection = highlightedNodeIds.size > 0 || searchQuery.length > 0;

    return edges
      .filter(e => nodeIds.has(e.source) && nodeIds.has(e.target))
      .map(e => ({
        ...e,
        animated: e.animated || highlightedEdgeIds.has(e.id),
        style: {
          ...e.style,
          stroke: highlightedEdgeIds.has(e.id) ? '#a78bfa' : e.style?.stroke,
          strokeOpacity: hasActiveSearchOrSelection && !highlightedEdgeIds.has(e.id) ? 0.05 : 1,
          strokeWidth: highlightedEdgeIds.has(e.id) ? 2 : e.style?.strokeWidth,
        }
      }));
  }, [edges, filteredNodes, showEdges, highlightedEdgeIds, highlightedNodeIds, searchQuery]);

  const selectedNode = useMemo(() => 
    nodes.find(n => n.id === selectedNodeId), 
    [nodes, selectedNodeId]
  );

  if (error) {
    return <div style={{ color: 'white', padding: 40, fontFamily: 'sans-serif' }}>{error}</div>;
  }

  if (!projectMap) {
    return <div style={{ color: 'white', padding: 40, fontFamily: 'sans-serif' }}>Loading map data...</div>;
  }

  const { stats } = projectMap;

  return (
    <>
      {/* ── Header ── */}
      <header className="header">
        <div className="header-left">
          <span className="header-logo">NEXT PROJECT MAP</span>
          <span className="header-dot" />
          <span className="header-project">{projectMap.projectName}</span>
        </div>
        <div className="header-stats">
          <div className="stat">
            <span className="stat-dot" style={{ background: 'var(--color-route)' }} />
            {stats.totalRoutes} routes
          </div>
          <div className="stat">
            <span className="stat-dot" style={{ background: 'var(--color-component)' }} />
            {stats.totalComponents} components
          </div>
          <div className="stat">
            <span className="stat-dot" style={{ background: 'var(--color-layout)' }} />
            {stats.totalLayouts} layouts
          </div>
          <div className="stat">
            <span className="stat-dot" style={{ background: 'var(--color-api)' }} />
            {stats.totalApiRoutes} api
          </div>
          <div className="stat">
            <span className="stat-dot" style={{ background: 'var(--color-client)' }} />
            {stats.clientComponents} client
          </div>
          <div className="stat">
            <span className="stat-dot" style={{ background: 'var(--color-server)' }} />
            {stats.serverComponents} server
          </div>
        </div>
      </header>

      {/* ── Canvas ── */}
      <div className="canvas-wrap" style={{ display: 'flex' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          {/* Floating Search */}
          <div className="floating-search">
            <svg className="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input 
              type="text" 
              placeholder="SEARCH PROJECT..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Floating Theme Switcher */}
          <div className="floating-theme">
            <div 
              className={`theme-switcher ${theme === 'light' ? 'is-light' : ''}`} 
              onClick={toggleTheme}
            >
              <div className="switcher-knob" />
              <div className="switcher-icon dark">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                </svg>
              </div>
              <div className="switcher-icon light">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="5"></circle>
                  <line x1="12" y1="1" x2="12" y2="3"></line>
                  <line x1="12" y1="21" x2="12" y2="23"></line>
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                  <line x1="1" y1="12" x2="3" y2="12"></line>
                  <line x1="21" y1="12" x2="23" y2="12"></line>
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
                </svg>
              </div>
            </div>
          </div>

          <ReactFlow
            nodes={filteredNodes}
            edges={filteredEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
            onNodeMouseLeave={() => setHoveredNodeId(null)}
            onPaneClick={() => setSelectedNodeId(null)}
            nodeTypes={nodeTypes}
            colorMode={theme}
            fitView
            fitViewOptions={{ padding: 0.3, maxZoom: 0.6 }}
            minZoom={0.1}
            maxZoom={2}
            defaultEdgeOptions={{
              type: 'smoothstep',
            }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1}
              color="#1a1a1a"
            />
            <Controls />
            <MiniMap
              nodeStrokeWidth={2}
              nodeColor={(node: Node) => {
                const data = node.data as CartographerNodeData;
                switch (data.nodeType) {
                  case 'route': return '#e8e8e8';
                  case 'layout': return '#a78bfa';
                  case 'component': return '#60a5fa';
                  case 'api': return '#34d399';
                  default: return '#555555';
                }
              }}
              maskColor="#0a0a0acc"
            />
          </ReactFlow>

          {/* ── Legend ── */}
          <div className="legend">
            <div className="legend-item">
              <span className="legend-color" style={{ background: '#e8e8e8' }} />
              Route
            </div>
            <div className="legend-item">
              <span className="legend-color" style={{ background: '#a78bfa' }} />
              Layout
            </div>
            <div className="legend-item">
              <span className="legend-color" style={{ background: '#60a5fa' }} />
              Component
            </div>
            <div className="legend-item">
              <span className="legend-color" style={{ background: '#34d399' }} />
              API Route
            </div>
            <div className="legend-item">
              <span className="legend-color" style={{ background: '#f472b6' }} />
              Client Boundary
            </div>
            <div style={{
              marginTop: 8,
              paddingTop: 8,
              borderTop: '1px solid #2a2a2a',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}>
              <label className="legend-item" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showComponents}
                  onChange={(e) => setShowComponents(e.target.checked)}
                  style={{ accentColor: '#60a5fa' }}
                />
                Components
              </label>
              <label className="legend-item" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showEdges}
                  onChange={(e) => setShowEdges(e.target.checked)}
                  style={{ accentColor: '#60a5fa' }}
                />
                Connections
              </label>
            </div>
          </div>
        </div>

        {/* ── Sidebar ── */}
        {selectedNode && (
          <aside className="sidebar">
            <div className="sidebar-header">
              <div className="sidebar-type">{(selectedNode.data as CartographerNodeData).nodeType.toUpperCase()}</div>
              <button className="sidebar-close" onClick={() => setSelectedNodeId(null)}>✕</button>
            </div>
            
            <h2 className="sidebar-title">{(selectedNode.data as CartographerNodeData).label}</h2>
            
            <div className="sidebar-section">
              <div className="sidebar-section-title">FILE PATH</div>
              <div className="sidebar-path">{(selectedNode.data as CartographerNodeData).filePath}</div>
            </div>

            <div className="sidebar-section">
              <div className="sidebar-section-title">PROPERTIES</div>
              <div className="sidebar-property">
                <span>Boundary</span>
                <span style={{ color: (selectedNode.data as CartographerNodeData).isClient ? '#f472b6' : '#60a5fa' }}>
                  {(selectedNode.data as CartographerNodeData).isClient ? 'Client' : 'Server'}
                </span>
              </div>
              <div className="sidebar-property">
                <span>Imports</span>
                <span>{edges.filter(e => e.source === selectedNode.id).length}</span>
              </div>
              <div className="sidebar-property">
                <span>Dependents</span>
                <span>{edges.filter(e => e.target === selectedNode.id).length}</span>
              </div>
            </div>

            {(selectedNode.data as CartographerNodeData).exports && (selectedNode.data as CartographerNodeData).exports!.length > 0 && (
              <div className="sidebar-section">
                <div className="sidebar-section-title">EXPORTS</div>
                <div className="sidebar-tags">
                  {(selectedNode.data as CartographerNodeData).exports!.map(exp => (
                    <span key={exp} className="sidebar-tag">{exp}</span>
                  ))}
                </div>
              </div>
            )}

            <div className="sidebar-section">
              <div className="sidebar-section-title">CONNECTIONS</div>
              <div className="sidebar-connections">
                {edges.filter(e => e.source === selectedNode.id || e.target === selectedNode.id).map(e => {
                  const otherId = e.source === selectedNode.id ? e.target : e.source;
                  const otherNode = nodes.find(n => n.id === otherId);
                  if (!otherNode) return null;
                  return (
                    <div 
                      key={e.id} 
                      className="sidebar-conn" 
                      onClick={() => setSelectedNodeId(otherId)}
                    >
                      <span className="sidebar-conn-arrow">{e.source === selectedNode.id ? '→' : '←'}</span>
                      <span className="sidebar-conn-name">{(otherNode.data as CartographerNodeData).label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}

export default App;
