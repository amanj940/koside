import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import {
  X,
  FolderTree,
  Code2,
  Terminal,
  Play,
  FileCode,
  Check,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  Layers,
  ChevronRight,
  ChevronDown,
  Folder,
  Send,
  Plus,
} from 'lucide-react';
import { useAppStore, WorkspaceFileNode } from '../store/useAppStore';
import { SunMark } from './SunMark';
import { FlagStripe } from './FlagStripe';

function getLanguageFromPath(filePath: string): string {
  if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) return 'typescript';
  if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) return 'javascript';
  if (filePath.endsWith('.json')) return 'json';
  if (filePath.endsWith('.css')) return 'css';
  if (filePath.endsWith('.html')) return 'html';
  if (filePath.endsWith('.md')) return 'markdown';
  if (filePath.endsWith('.py')) return 'python';
  if (filePath.endsWith('.rs')) return 'rust';
  if (filePath.endsWith('.sh') || filePath.endsWith('.bash')) return 'shell';
  return 'plaintext';
}

export const KosStudioModal: React.FC = () => {
  const {
    studioOpen,
    setStudioOpen,
    workspaceTree,
    selectedStudioFile,
    selectedFileContent,
    selectStudioFile,
    terminalLogs,
    runTerminalCommand,
    diagnosticsStatus,
    runDiagnosticsCheck,
    settings,
  } = useAppStore();

  const [openTabs, setOpenTabs] = useState<string[]>([
    'src/App.tsx',
    'src/server/agentOrchestrator.ts',
  ]);
  const [terminalInput, setTerminalInput] = useState('');
  const [isRunningCommand, setIsRunningCommand] = useState(false);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (studioOpen) {
      terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [terminalLogs, studioOpen]);

  if (!studioOpen) return null;

  const handleOpenFile = (path: string) => {
    if (!openTabs.includes(path)) {
      setOpenTabs([...openTabs, path]);
    }
    selectStudioFile(path);
  };

  const handleCloseTab = (e: React.MouseEvent, path: string) => {
    e.stopPropagation();
    const remaining = openTabs.filter((t) => t !== path);
    setOpenTabs(remaining);
    if (selectedStudioFile === path && remaining.length > 0) {
      selectStudioFile(remaining[remaining.length - 1]);
    }
  };

  const handleTerminalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminalInput.trim() || isRunningCommand) return;

    const cmd = terminalInput.trim();
    setTerminalInput('');
    setIsRunningCommand(true);

    await runTerminalCommand(cmd);
    setIsRunningCommand(false);
  };

  const renderTree = (node: WorkspaceFileNode) => {
    if (node.isDirectory) {
      return (
        <div key={node.path} className="flex flex-col">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-white/80 hover:bg-white/5 font-medium select-none text-xs">
            <Folder className="w-3.5 h-3.5 text-[#FED100]" />
            <span>{node.name}</span>
          </div>
          <div className="pl-3.5 border-l border-white/5 ml-2 flex flex-col gap-0.5">
            {node.children?.map((child) => renderTree(child))}
          </div>
        </div>
      );
    }

    const isSelected = selectedStudioFile === node.path;
    return (
      <button
        key={node.path}
        onClick={() => handleOpenFile(node.path)}
        className={`flex items-center gap-2 px-2 py-1 rounded-lg text-left cursor-pointer transition-colors ${
          isSelected
            ? 'bg-[#222A25] text-white font-medium shadow-xs'
            : 'text-[#A5ABA5] hover:bg-white/5 hover:text-white'
        }`}
      >
        <FileCode
          className={`w-3.5 h-3.5 shrink-0 ${
            isSelected ? 'text-[#FED100]' : 'text-[#8F968F]'
          }`}
        />
        <span className="truncate text-xs">{node.name}</span>
      </button>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="K.O.S Studio Workspace"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-150"
    >
      <div className="w-full h-full max-w-7xl max-h-[920px] bg-[#0B0E0C] border border-white/10 rounded-[24px] shadow-[0_25px_80px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden relative">
        {/* Top Flag Stripe */}
        <FlagStripe height={3} />

        {/* Window Titlebar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 bg-[#141A16] select-none">
          <div className="flex items-center gap-3">
            <SunMark variant="icon" size={20} />
            <span className="text-sm font-medium text-white tracking-tight">
              K.O.S Studio — Monaco Editor & Autonomous Workspace
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#278E43]/20 text-[#28C840] border border-[#278E43]/40 font-mono">
              ENGINE: {settings.model}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-white/80 font-mono">
              AUTONOMY: {settings.autonomyLevel.replace('_', ' ').toUpperCase()}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={runDiagnosticsCheck}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#A5ABA5] hover:text-white transition-colors cursor-pointer"
              title="Run compiler & linter checks"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#28C840]" />
              <span>Verify Codebase</span>
            </button>
            <button
              onClick={() => setStudioOpen(false)}
              aria-label="Close K.O.S Studio"
              className="p-1.5 rounded-lg text-[#8F968F] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Studio Workspace Layout */}
        <div className="flex-1 flex overflow-hidden">
          {/* Column 1: Live Project Explorer */}
          <div className="w-64 bg-[#0E1310] border-r border-white/5 flex flex-col shrink-0">
            <div className="px-4 py-3 text-xs uppercase tracking-wider text-[#8F968F] font-semibold flex items-center justify-between border-b border-white/5">
              <span>Workspace Files</span>
              <FolderTree className="w-4 h-4 text-[#FED100]" />
            </div>

            <div className="flex-1 px-2 py-2 overflow-y-auto text-xs sidebar-scrollbar">
              {workspaceTree ? (
                renderTree(workspaceTree)
              ) : (
                <div className="p-3 text-xs text-[#8F968F] flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading workspace tree...</span>
                </div>
              )}
            </div>
          </div>

          {/* Column 2: Monaco Code Editor with Tabs */}
          <div className="flex-1 flex flex-col bg-[#050605] overflow-hidden">
            {/* Editor Multi-Tabs Bar */}
            <div className="flex items-center justify-between border-b border-white/10 bg-[#0B0E0C] px-2 select-none overflow-x-auto">
              <div className="flex items-center gap-1">
                {openTabs.map((tab) => {
                  const isActive = selectedStudioFile === tab;
                  const filename = tab.split('/').pop() || tab;
                  return (
                    <div
                      key={tab}
                      onClick={() => selectStudioFile(tab)}
                      className={`flex items-center gap-2 px-3 py-2 text-xs font-mono cursor-pointer transition-colors border-t-2 ${
                        isActive
                          ? 'bg-[#0B0E0C] border-[#FED100] text-white font-medium'
                          : 'bg-[#0E1310] border-transparent text-[#8F968F] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Code2
                        className={`w-3.5 h-3.5 ${
                          isActive ? 'text-[#FED100]' : 'text-[#8F968F]'
                        }`}
                      />
                      <span>{filename}</span>
                      <button
                        onClick={(e) => handleCloseTab(e, tab)}
                        className="hover:text-red-400 p-0.5 rounded"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {diagnosticsStatus && (
                <div className="text-[11px] font-mono flex items-center gap-1.5 text-[#28C840] pr-3">
                  <Check className="w-3 h-3" />
                  <span>
                    {diagnosticsStatus.success ? 'Diagnostics Clean' : 'Issues Detected'}
                  </span>
                </div>
              )}
            </div>

            {/* Real Monaco Editor Container */}
            <div className="flex-1 relative bg-[#0B0E0C]">
              <Editor
                height="100%"
                path={selectedStudioFile}
                language={getLanguageFromPath(selectedStudioFile)}
                value={selectedFileContent}
                theme="vs-dark"
                loading={
                  <div className="h-full w-full flex items-center justify-center bg-[#0B0E0C] gap-3 text-sm text-[#8F968F]">
                    <SunMark variant="icon" size={24} className="animate-spin" />
                    <span>Loading Monaco Editor...</span>
                  </div>
                }
                options={{
                  fontSize: 13,
                  fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Monaco, 'Courier New', monospace",
                  fontLigatures: true,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  smoothScrolling: true,
                  cursorBlinking: 'smooth',
                  renderLineHighlight: 'all',
                  overviewRulerBorder: false,
                  padding: { top: 12, bottom: 12 },
                  lineNumbersMinChars: 3,
                }}
              />
            </div>

            {/* Column 3 / Bottom: Interactive Terminal & Feedback Loop */}
            <div className="h-52 border-t border-white/10 bg-[#000000] p-3 flex flex-col font-mono text-xs select-text">
              <div className="flex items-center justify-between text-[#8F968F] pb-2 border-b border-white/5 select-none">
                <div className="flex items-center gap-2">
                  <Terminal className="w-3.5 h-3.5 text-[#28C840]" />
                  <span className="text-white font-medium">kos-terminal (Sandboxed Bash PTY)</span>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="text-[#8F968F]">sandbox: isolated root</span>
                  <span className="text-[#28C840] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#28C840] animate-pulse" />
                    READY
                  </span>
                </div>
              </div>

              {/* Logs */}
              <div className="flex-1 my-2 text-[#8F968F] overflow-y-auto leading-relaxed select-text sidebar-scrollbar">
                {terminalLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className={`${
                      log.startsWith('$')
                        ? 'text-[#FED100]'
                        : log.includes('Error') || log.includes('error') || log.includes('blocked')
                        ? 'text-[#FF5F57]'
                        : log.includes('Clean') || log.includes('passed') || log.includes('success')
                        ? 'text-[#28C840]'
                        : 'text-[#A5ABA5]'
                    }`}
                  >
                    {log}
                  </div>
                ))}
                {isRunningCommand && (
                  <div className="flex items-center gap-2 text-[#FED100] mt-1">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Running child process...</span>
                  </div>
                )}
                <div ref={terminalEndRef} />
              </div>

              {/* Interactive Command Input Form */}
              <form onSubmit={handleTerminalSubmit} className="flex items-center gap-2 pt-1 border-t border-white/10">
                <span className="text-[#FED100] font-bold">$</span>
                <input
                  type="text"
                  value={terminalInput}
                  onChange={(e) => setTerminalInput(e.target.value)}
                  placeholder="Run authorized command (e.g. date +%s%N, npm test, git status, ls)..."
                  className="flex-1 bg-transparent border-none text-white text-xs outline-none placeholder-[#555C56]"
                />
                <button
                  type="submit"
                  disabled={isRunningCommand || !terminalInput.trim()}
                  className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] text-white disabled:opacity-30 cursor-pointer flex items-center gap-1"
                >
                  <Send className="w-3 h-3" />
                  <span>Execute</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
