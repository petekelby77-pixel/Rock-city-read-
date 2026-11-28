import React, { useMemo, useState } from 'react';
import { ChevronRight, CheckCircle2, RefreshCw, Database, Cpu, Layers } from 'lucide-react';
import { ACCENT_TEXT } from './ui.jsx';

const ICONS = { Database, Cpu, Layers, RefreshCw };

export default function ArchitectureTab({ data }) {
  const nodes = data.architecture;
  const [selectedNodeId, setSelectedNodeId] = useState('qiso');
  const activeNode = useMemo(() => nodes.find((n) => n.id === selectedNodeId) || nodes[1] || nodes[0], [nodes, selectedNodeId]);
  if (!activeNode) return null;

  return (
    <div className="space-y-6">
      <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-4">
        <span className="text-xs font-mono uppercase tracking-wider text-cyan-400">System Specification &amp; Intelligence Topology</span>
        <h2 className="text-lg font-semibold text-white mt-0.5">QISO End-to-End Quantitative Intelligence Architecture</h2>
        <p className="text-xs text-slate-400 mt-1">
          Select any stage below to inspect its processing modules, data payload and operating figures.
        </p>
        <p className="text-[11px] font-mono text-amber-300/80 mt-1.5">{data.architectureNote}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 relative">
        {nodes.map((node) => {
          const Icon = ICONS[node.icon] || Cpu;
          const isSelected = node.id === activeNode.id;
          return (
            <div key={node.id} className="relative flex flex-col">
              <button
                onClick={() => setSelectedNodeId(node.id)}
                aria-pressed={isSelected}
                className={`flex-1 text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected ? 'bg-[#162033] border-cyan-400 shadow-lg shadow-cyan-500/10' : 'bg-[#121826] border-[#1E293B] hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#0B0F17] border border-[#1E293B] ${ACCENT_TEXT[node.accent] || 'text-cyan-400'}`}>STAGE {node.step}</span>
                    <Icon className={`w-5 h-5 ${isSelected ? 'text-cyan-400' : 'text-slate-500'}`} />
                  </div>
                  <h3 className="text-sm font-bold text-white tracking-wide">{node.title}</h3>
                  <p className="text-xs text-slate-400 mt-1">{node.subtitle}</p>
                </div>
                <div className="mt-4 pt-2.5 border-t border-[#1E293B] flex items-center justify-between text-[11px] font-mono">
                  <span className={isSelected ? 'text-cyan-300' : 'text-slate-500'}>{isSelected ? 'INSPECTING SPECS' : 'Click to inspect'}</span>
                  <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-cyan-400' : 'text-slate-600'}`} />
                </div>
              </button>
            </div>
          );
        })}
      </div>

      <div className="bg-[#0D131F] border border-dashed border-[#1E293B] rounded-lg px-4 py-2.5 flex items-center justify-between text-xs font-mono text-slate-400">
        <span className="flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
          <span>FEEDBACK LOOP: Stage 04 settlement results feed back into Stage 02 model evaluation and tuning</span>
        </span>
      </div>

      <div className="bg-[#121826] border border-[#1E293B] rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#1E293B]">
          <div>
            <span className="text-xs font-mono text-cyan-400">STAGE {activeNode.step} SPECIFICATION</span>
            <h3 className="text-xl font-bold text-white mt-1">{activeNode.title}</h3>
            <p className="text-sm text-slate-300 mt-1 max-w-3xl">{activeNode.summary}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {activeNode.metrics.map((metric) => (
              <div key={metric.label} className="bg-[#0B0F17] border border-[#1E293B] rounded-lg px-3.5 py-2">
                <div className="text-[10px] font-mono uppercase text-slate-400">{metric.label}</div>
                <div className="text-sm font-mono font-bold text-emerald-400 mt-0.5">{metric.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-5">
          <div className="lg:col-span-7 space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400">Core Sub-Processes &amp; Algorithms</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeNode.submodules.map((sub) => (
                <div key={sub.name} className="bg-[#0B0F17] border border-[#1E293B] rounded-lg p-3.5">
                  <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{sub.name}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{sub.detail}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 flex flex-col">
            <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">QISO Payload / JSON Schema</h4>
            <pre className="flex-1 bg-[#080B11] border border-[#1E293B] rounded-lg p-4 text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed">
              {activeNode.schemaSnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
