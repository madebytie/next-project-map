import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { CartographerNodeData } from '../types';

const TYPE_STYLES: Record<string, { icon: string; accent: string; bg: string }> = {
  route:       { icon: '◆', accent: 'var(--color-route)', bg: 'var(--bg-card)' },
  layout:      { icon: '▣', accent: 'var(--color-layout)', bg: 'var(--bg-card)' },
  component:   { icon: '◇', accent: 'var(--color-component)', bg: 'var(--bg-card)' },
  api:         { icon: '⚡', accent: 'var(--color-api)', bg: 'var(--bg-card)' },
  loading:     { icon: '◌', accent: '#fbbf24', bg: 'var(--bg-card)' },
  error:       { icon: '✕', accent: '#f87171', bg: 'var(--bg-card)' },
  'not-found': { icon: '?', accent: '#f87171', bg: 'var(--bg-card)' },
  middleware:   { icon: '▬', accent: '#c084fc', bg: 'var(--bg-card)' },
};

export function CartographerNode({ data }: NodeProps) {
  const nodeData = data as CartographerNodeData & { isDimmed?: boolean; isSelected?: boolean };
  const style = TYPE_STYLES[nodeData.nodeType] || TYPE_STYLES.component;
  const isClient = nodeData.isClient;

  const isHot = (nodeData.importCount || 0) + (nodeData.metadata?.dependentCount || 0) > 10;

  return (
    <div 
      className={`cartographer-node ${nodeData.isDimmed ? 'node-dimmed' : ''} ${nodeData.isSelected ? 'node-selected' : ''}`}
      style={{
        background: style.bg,
        border: `1px solid ${nodeData.isSelected ? '#a78bfa' : isHot ? style.accent + '66' : style.accent + '22'}`,
        borderRadius: 12,
        padding: '16px 20px',
        minWidth: 240,
        maxWidth: 340,
        fontFamily: "'Inter', sans-serif",
        cursor: 'grab',
        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        opacity: nodeData.isDimmed ? 0.3 : 1,
        filter: nodeData.isDimmed ? 'grayscale(0.5)' : 'none',
        boxShadow: nodeData.isSelected ? '0 0 30px #a78bfa22' : isHot ? `0 0 20px ${style.accent}11` : 'none',
      }}
    onMouseEnter={(e) => {
      (e.currentTarget as HTMLElement).style.borderColor = `${style.accent}55`;
      (e.currentTarget as HTMLElement).style.boxShadow = `0 0 20px ${style.accent}11`;
    }}
    onMouseLeave={(e) => {
      (e.currentTarget as HTMLElement).style.borderColor = nodeData.isSelected ? '#a78bfa' : isHot ? `${style.accent}66` : `${style.accent}22`;
      (e.currentTarget as HTMLElement).style.boxShadow = nodeData.isSelected ? '0 0 30px #a78bfa22' : isHot ? `0 0 20px ${style.accent}11` : 'none';
    }}
    >
      <Handle type="target" position={Position.Top} style={{
        background: style.accent,
        width: 8,
        height: 8,
        border: 'none',
      }} />

      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <span style={{
          color: style.accent,
          fontSize: 16,
          fontFamily: "'JetBrains Mono', monospace",
          fontWeight: 600,
        }}>{style.icon}</span>
        <span style={{
          fontSize: 13,
          fontFamily: "'JetBrains Mono', monospace",
          color: style.accent,
          fontWeight: 500,
          textTransform: 'uppercase',
          letterSpacing: '0.8px',
        }}>{nodeData.nodeType}</span>
        {isClient !== undefined && (
          <span style={{
            fontSize: 10,
            fontFamily: "'JetBrains Mono', monospace",
            padding: '2px 7px',
            borderRadius: 4,
            background: isClient ? '#f472b615' : '#60a5fa15',
            color: isClient ? '#f472b6' : '#60a5fa',
            border: `1px solid ${isClient ? '#f472b622' : '#60a5fa22'}`,
            marginLeft: 'auto',
            fontWeight: 600,
          }}>
            {isClient ? 'CLIENT' : 'SERVER'}
          </span>
        )}
      </div>

      {/* Name */}
      <div style={{
        fontSize: 16,
        fontWeight: 600,
        color: 'var(--text-primary)',
        lineHeight: 1.4,
        wordBreak: 'break-word',
      }}>{nodeData.label}</div>

      {/* Exports */}
      {nodeData.exports && nodeData.exports.length > 0 && (
        <div style={{
          marginTop: 10,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
        }}>
          {nodeData.exports.slice(0, 3).map(exp => (
            <span key={exp} style={{
              fontSize: 10,
              fontFamily: "'JetBrains Mono', monospace",
              padding: '2px 7px',
              borderRadius: 4,
              background: 'var(--bg-primary)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border)',
            }}>{exp}</span>
          ))}
          {nodeData.exports.length > 3 && (
            <span style={{
              fontSize: 10,
              color: 'var(--text-muted)',
              fontFamily: "'JetBrains Mono', monospace",
              paddingTop: 3,
            }}>+{nodeData.exports.length - 3}</span>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Bottom} style={{
        background: style.accent,
        width: 6,
        height: 6,
        border: 'none',
      }} />
    </div>
  );
}
