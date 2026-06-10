import React, { useState, useEffect } from 'react';
import { useHexEditor } from './hooks/useHexEditor';
import { Toolbar } from './components/Toolbar';
import { ByteInspector } from './components/ByteInspector';
import { HexGrid } from './components/HexGrid';
import { UploadCloud } from 'lucide-react';

function App() {
  const {
    buffer,
    fileName,
    cursorOffset,
    selectionBounds,
    undoStack,
    redoStack,
    searchResults,
    currentSearchIndex,
    loadFile,
    updateByte,
    undo,
    redo,
    selectRange,
    executeSearch,
    goToNextMatch,
    goToPrevMatch,
    goToOffset,
  } = useHexEditor();

  const [isDragOver, setIsDragOver] = useState(false);

  // Global Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, CMD+Z, CMD+Shift+Z or CMD+Y)
  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      
      if (isCmdOrCtrl && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if (isCmdOrCtrl && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    
    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [undo, redo]);

  // Drag and Drop event handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (result instanceof ArrayBuffer) {
        loadFile(new Uint8Array(result), file.name);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Download buffer as file
  const handleSaveFile = () => {
    const blob = new Blob([buffer as any], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div 
      className="app-container"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* File Drag and Drop Overlay */}
      {isDragOver && (
        <div className="drag-overlay">
          <UploadCloud size={64} className="drag-icon-pulse" />
          <h2 style={{ marginTop: 16, color: 'var(--accent-cyan)' }}>Drop File to Load</h2>
          <p style={{ color: 'var(--text-secondary)' }}>Release your mouse to load this binary into HextEdit</p>
        </div>
      )}

      {/* Main Toolbar */}
      <Toolbar
        fileName={fileName}
        fileSize={buffer.length}
        undoStackLength={undoStack.length}
        redoStackLength={redoStack.length}
        searchResultsLength={searchResults.length}
        currentSearchIndex={currentSearchIndex}
        onLoadFile={loadFile}
        onSaveFile={handleSaveFile}
        onUndo={undo}
        onRedo={redo}
        onSearch={executeSearch}
        onNextMatch={goToNextMatch}
        onPrevMatch={goToPrevMatch}
        onGoToOffset={goToOffset}
      />

      {/* Main Workspace (Sidebar + Hex Grid) */}
      <div className="workspace-main flex-row flex-grow overflow-hidden">
        {/* Byte Inspector Sidebar (Left Side) */}
        <ByteInspector
          buffer={buffer}
          cursorOffset={cursorOffset}
          selectionBounds={selectionBounds}
          onUpdateByte={updateByte}
        />

        {/* Core Hex Grid (Right Side) */}
        <HexGrid
          buffer={buffer}
          cursorOffset={cursorOffset}
          selectionBounds={selectionBounds}
          searchResults={searchResults}
          currentSearchIndex={currentSearchIndex}
          onUpdateByte={updateByte}
          onSelectRange={selectRange}
        />
      </div>

      {/* Extra layout style definitions */}
      <style>{`
        .app-container {
          display: flex;
          flex-direction: column;
          height: 100vh;
          width: 100vw;
          overflow: hidden;
          background-color: var(--bg-app);
        }
        .workspace-main {
          display: flex;
          flex-direction: row;
          flex: 1;
          overflow: hidden;
          padding: 6px 12px 12px 12px;
          gap: 12px;
        }
        .flex-grow {
          flex-grow: 1;
        }
        .overflow-hidden {
          overflow: hidden;
        }
        .drag-icon-pulse {
          color: var(--accent-cyan);
          animation: pulse 1.5s infinite ease-in-out;
        }
        @keyframes pulse {
          0%, 100% { transform: scale(1); opacity: 0.8; }
          50% { transform: scale(1.15); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

export default App;
