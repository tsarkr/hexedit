import React, { useRef, useState } from 'react';
import { 
  FolderOpen, 
  Save, 
  Undo2, 
  Redo2, 
  Search, 
  ChevronDown, 
  ChevronUp, 
  ArrowRight,
  Sparkles
} from 'lucide-react';

interface ToolbarProps {
  fileName: string;
  fileSize: number;
  undoStackLength: number;
  redoStackLength: number;
  searchResultsLength: number;
  currentSearchIndex: number;
  onLoadFile: (buffer: Uint8Array, name: string) => void;
  onSaveFile: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSearch: (query: string, type: 'text' | 'hex') => void;
  onNextMatch: () => void;
  onPrevMatch: () => void;
  onGoToOffset: (offset: number) => boolean;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  fileName,
  fileSize,
  undoStackLength,
  redoStackLength,
  searchResultsLength,
  currentSearchIndex,
  onLoadFile,
  onSaveFile,
  onUndo,
  onRedo,
  onSearch,
  onNextMatch,
  onPrevMatch,
  onGoToOffset
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'text' | 'hex'>('text');
  
  // Go-to offset state
  const [goToValue, setGoToValue] = useState('');
  const [goToError, setGoToError] = useState(false);

  // File size formatting helper
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Handle file import
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (result instanceof ArrayBuffer) {
        onLoadFile(new Uint8Array(result), file.name);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  // Handle search submission
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchQuery, searchType);
  };

  // Handle Go-To offset submission
  const handleGoToSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let offset = -1;
    
    // Parse hex (e.g., "0x1a", "1A") or decimal (e.g. "26")
    const val = goToValue.trim();
    if (/^(0x|0X)[0-9a-fA-F]+$/.test(val)) {
      offset = parseInt(val.substring(2), 16);
    } else if (/^[0-9a-fA-F]+[hH]$/.test(val)) {
      offset = parseInt(val.substring(0, val.length - 1), 16);
    } else if (/^[0-9]+$/.test(val)) {
      offset = parseInt(val, 10);
    } else if (/^[0-9a-fA-F]+$/.test(val) && val.length > 0) {
      // If it looks like hex but has no prefix, try to parse as hex if it contains a-f
      if (/[a-fA-F]/.test(val)) {
        offset = parseInt(val, 16);
      } else {
        // Otherwise parse as decimal, fallback to hex if it fails
        offset = parseInt(val, 10);
      }
    }

    if (offset >= 0) {
      const success = onGoToOffset(offset);
      if (success) {
        setGoToError(false);
      } else {
        setGoToError(true);
      }
    } else {
      setGoToError(true);
    }
  };

  // Quick load sample generator
  const loadSampleFile = () => {
    const sampleSize = 1024;
    const buffer = new Uint8Array(sampleSize);
    
    // 1. ELF header
    const elfHeader = [0x7F, 0x45, 0x4C, 0x46, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    buffer.set(elfHeader, 0);

    // 2. Write interesting message
    const encoder = new TextEncoder();
    const welcome = encoder.encode("HextEdit Sample Executable. Welcome to the binary editor! Inspect the hex data and play around with values.");
    buffer.set(welcome, 0x40);

    // 3. Fill some repeating patterns
    for (let i = 0x100; i < 0x200; i++) {
      buffer[i] = i & 0xFF;
    }
    
    // 4. Fill some random noise
    for (let i = 0x200; i < sampleSize; i++) {
      buffer[i] = Math.floor(Math.random() * 256);
    }

    onLoadFile(buffer, "sample_elf.bin");
  };

  return (
    <div className="toolbar-container glass-panel">
      {/* Brand & File Details */}
      <div className="toolbar-section flex-row gap-12 align-center">
        <div className="brand flex-row align-center gap-6">
          <div className="brand-logo">HE</div>
          <span className="brand-name">HextEdit</span>
        </div>
        <div className="divider" />
        <div className="file-info flex-column">
          <span className="file-name text-ellipsis" title={fileName}>
            {fileName}
          </span>
          <span className="file-size">{formatFileSize(fileSize)}</span>
        </div>
      </div>

      {/* File & Edit Operations */}
      <div className="toolbar-section flex-row gap-6 align-center">
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          style={{ display: 'none' }} 
        />
        <button onClick={triggerFileInput} className="tooltip-trigger" title="Open File">
          <FolderOpen size={16} />
          <span>Open</span>
        </button>
        <button onClick={onSaveFile} className="tooltip-trigger" title="Save / Export File">
          <Save size={16} />
          <span>Save</span>
        </button>
        <button onClick={loadSampleFile} className="tooltip-trigger secondary" title="Load Sample Binary">
          <Sparkles size={14} className="icon-gold" />
          <span>Sample</span>
        </button>

        <div className="divider" />

        <button 
          onClick={onUndo} 
          disabled={undoStackLength === 0} 
          className="tooltip-trigger" 
          title={`Undo (${undoStackLength} states)`}
        >
          <Undo2 size={16} />
        </button>
        <button 
          onClick={onRedo} 
          disabled={redoStackLength === 0} 
          className="tooltip-trigger" 
          title={`Redo (${redoStackLength} states)`}
        >
          <Redo2 size={16} />
        </button>
      </div>

      {/* Search Panel */}
      <form onSubmit={handleSearchSubmit} className="toolbar-section search-panel flex-row gap-6 align-center">
        <div className="search-input-wrapper flex-row align-center">
          <Search size={14} className="search-icon" />
          <input
            type="text"
            placeholder="Search pattern..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              // Trigger search immediately for live update (incremental)
              onSearch(e.target.value, searchType);
            }}
          />
          <select 
            value={searchType} 
            onChange={(e) => {
              const newType = e.target.value as 'text' | 'hex';
              setSearchType(newType);
              onSearch(searchQuery, newType);
            }}
          >
            <option value="text">Text</option>
            <option value="hex">Hex</option>
          </select>
        </div>

        {searchResultsLength > 0 && (
          <div className="search-results-counter flex-row align-center gap-4">
            <span className="match-index">
              {currentSearchIndex + 1}/{searchResultsLength}
            </span>
            <button type="button" onClick={onPrevMatch} className="btn-icon">
              <ChevronUp size={14} />
            </button>
            <button type="button" onClick={onNextMatch} className="btn-icon">
              <ChevronDown size={14} />
            </button>
          </div>
        )}
      </form>

      {/* Go-To Offset */}
      <form onSubmit={handleGoToSubmit} className="toolbar-section goto-panel flex-row gap-6 align-center">
        <input
          type="text"
          placeholder="Go to offset (e.g. 0x10, 256)"
          value={goToValue}
          onChange={(e) => {
            setGoToValue(e.target.value);
            setGoToError(false);
          }}
          className={goToError ? 'input-error' : ''}
        />
        <button type="submit" title="Navigate to Offset">
          <ArrowRight size={16} />
          <span>Go</span>
        </button>
      </form>

      {/* Inline styles for Toolbar component */}
      <style>{`
        .toolbar-container {
          display: flex;
          flex-flow: row wrap;
          align-items: center;
          justify-content: space-between;
          padding: 8px 16px;
          gap: 16px;
          margin: 12px 12px 6px 12px;
          z-index: 10;
        }
        .toolbar-section {
          flex: none;
        }
        .flex-row {
          display: flex;
          flex-direction: row;
        }
        .flex-column {
          display: flex;
          flex-direction: column;
        }
        .gap-4 { gap: 4px; }
        .gap-6 { gap: 6px; }
        .gap-12 { gap: 12px; }
        .align-center {
          align-items: center;
        }
        .brand {
          font-weight: 700;
          font-size: 16px;
          color: var(--text-primary);
        }
        .brand-logo {
          background: linear-gradient(135deg, var(--accent-cyan), var(--accent-blue));
          color: #000;
          padding: 4px 6px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.5px;
        }
        .brand-name {
          letter-spacing: -0.5px;
          background: linear-gradient(90deg, #fff, var(--text-secondary));
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .divider {
          width: 1px;
          height: 24px;
          background: var(--border-color);
        }
        .file-info {
          max-width: 180px;
        }
        .file-name {
          font-size: 13px;
          font-weight: 600;
          color: var(--text-primary);
        }
        .text-ellipsis {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .file-size {
          font-size: 11px;
          color: var(--text-muted);
        }
        .search-input-wrapper {
          position: relative;
          background: rgba(0, 0, 0, 0.3);
          border: 1px solid var(--border-color);
          border-radius: 6px;
          padding-left: 8px;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .search-input-wrapper:focus-within {
          border-color: var(--border-focus);
          box-shadow: 0 0 0 2px rgba(0, 242, 254, 0.15);
        }
        .search-input-wrapper input {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          padding-left: 4px;
          width: 140px;
        }
        .search-input-wrapper select {
          background: transparent !important;
          border: none !important;
          border-left: 1px solid var(--border-color) !important;
          border-radius: 0 6px 6px 0;
          padding: 4px 8px;
          font-size: 11px;
          cursor: pointer;
          color: var(--text-secondary);
        }
        .search-icon {
          color: var(--text-muted);
        }
        .search-results-counter {
          font-size: 12px;
          color: var(--accent-orange);
          background: rgba(255, 159, 28, 0.1);
          border: 1px solid rgba(255, 159, 28, 0.2);
          border-radius: 6px;
          padding: 2px 6px;
        }
        .match-index {
          font-family: var(--font-mono);
          font-size: 11px;
          font-weight: 600;
          margin-right: 4px;
        }
        .btn-icon {
          background: transparent;
          border: none;
          padding: 2px;
          border-radius: 4px;
          color: var(--text-secondary);
        }
        .btn-icon:hover {
          background: rgba(255, 255, 255, 0.1);
          color: var(--text-primary);
        }
        .goto-panel input {
          width: 180px;
        }
        .input-error {
          border-color: var(--accent-red) !important;
          box-shadow: 0 0 0 2px rgba(231, 29, 54, 0.15) !important;
        }
        .icon-gold {
          color: var(--accent-orange);
        }
      `}</style>
    </div>
  );
};
