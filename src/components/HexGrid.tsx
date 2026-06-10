import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';

interface SearchResult {
  offset: number;
  length: number;
}

interface HexGridProps {
  buffer: Uint8Array;
  cursorOffset: number | null;
  selectionBounds: { start: number; end: number; length: number } | null;
  searchResults: SearchResult[];
  currentSearchIndex: number;
  onUpdateByte: (offset: number, value: number) => void;
  onSelectRange: (start: number | null, end: number | null) => void;
}

const ROW_HEIGHT = 22; // px per row
const BYTES_PER_ROW = 16;

export const HexGrid: React.FC<HexGridProps> = ({
  buffer,
  cursorOffset,
  selectionBounds,
  searchResults,
  currentSearchIndex,
  onUpdateByte,
  onSelectRange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Virtual scroll states
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(500);
  
  // Interaction states
  const [activeColumn, setActiveColumn] = useState<'hex' | 'ascii'>('hex');
  const [nibblePart, setNibblePart] = useState<'high' | 'low'>('high'); // high nibble (1st char), low nibble (2nd char)
  const [isMouseDown, setIsMouseDown] = useState(false);

  // Resize listener for virtual scroll viewport
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerHeight(entry.contentRect.height || 500);
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  // Math for virtualization
  const totalRows = Math.ceil(buffer.length / BYTES_PER_ROW);
  const totalHeight = totalRows * ROW_HEIGHT;
  
  const startRow = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2);
  const endRow = Math.min(totalRows, Math.ceil((scrollTop + containerHeight) / ROW_HEIGHT) + 2);
  
  const topPadding = startRow * ROW_HEIGHT;
  const bottomPadding = Math.max(0, totalHeight - (endRow * ROW_HEIGHT));

  // Focus utility
  const focusGrid = () => {
    containerRef.current?.focus();
  };

  // Selection mouse drag handlers
  const handleByteMouseDown = (offset: number, column: 'hex' | 'ascii', e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left click
    e.preventDefault();
    setIsMouseDown(true);
    setActiveColumn(column);
    setNibblePart('high');
    onSelectRange(offset, offset);
    focusGrid();
  };

  const handleByteMouseEnter = (offset: number) => {
    if (isMouseDown) {
      onSelectRange(cursorOffset, offset);
    }
  };

  // Global mouse up listener for finishing drag selection
  useEffect(() => {
    const handleMouseUp = () => {
      setIsMouseDown(false);
    };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  // Keyboard navigation & editing
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (cursorOffset === null) return;
    
    // 1. Navigation Keys
    let nextOffset = cursorOffset;
    let handled = false;
    
    switch (e.key) {
      case 'ArrowLeft':
        nextOffset = Math.max(0, cursorOffset - 1);
        setNibblePart('high');
        handled = true;
        break;
      case 'ArrowRight':
        nextOffset = Math.min(buffer.length - 1, cursorOffset + 1);
        setNibblePart('high');
        handled = true;
        break;
      case 'ArrowUp':
        nextOffset = Math.max(0, cursorOffset - BYTES_PER_ROW);
        setNibblePart('high');
        handled = true;
        break;
      case 'ArrowDown':
        nextOffset = Math.min(buffer.length - 1, cursorOffset + BYTES_PER_ROW);
        setNibblePart('high');
        handled = true;
        break;
      case 'PageUp':
        nextOffset = Math.max(0, cursorOffset - BYTES_PER_ROW * 15);
        setNibblePart('high');
        handled = true;
        break;
      case 'PageDown':
        nextOffset = Math.min(buffer.length - 1, cursorOffset + BYTES_PER_ROW * 15);
        setNibblePart('high');
        handled = true;
        break;
      case 'Home':
        // Start of current row or file
        nextOffset = cursorOffset - (cursorOffset % BYTES_PER_ROW);
        setNibblePart('high');
        handled = true;
        break;
      case 'End':
        // End of current row or file
        nextOffset = Math.min(buffer.length - 1, cursorOffset - (cursorOffset % BYTES_PER_ROW) + BYTES_PER_ROW - 1);
        setNibblePart('high');
        handled = true;
        break;
      case 'Tab':
        // Switch between Hex and ASCII column editing
        setActiveColumn(prev => prev === 'hex' ? 'ascii' : 'hex');
        setNibblePart('high');
        handled = true;
        break;
      default:
        break;
    }

    if (handled) {
      e.preventDefault();
      if (e.shiftKey) {
        onSelectRange(cursorOffset, nextOffset);
      } else {
        onSelectRange(nextOffset, nextOffset);
      }
      scrollOffsetIntoView(nextOffset);
      return;
    }

    // 2. Editing keys
    if (e.ctrlKey || e.metaKey || e.altKey) return; // Let hotkeys like Undo pass

    const byteVal = buffer[cursorOffset];

    if (activeColumn === 'hex') {
      const char = e.key.toLowerCase();
      // Hex editing (0-9, a-f)
      if (/^[0-9a-f]$/.test(char)) {
        e.preventDefault();
        const nibVal = parseInt(char, 16);
        let nextByteVal = byteVal;
        
        if (nibblePart === 'high') {
          nextByteVal = (nibVal << 4) | (byteVal & 0x0F);
          onUpdateByte(cursorOffset, nextByteVal);
          setNibblePart('low');
        } else {
          nextByteVal = (byteVal & 0xF0) | nibVal;
          onUpdateByte(cursorOffset, nextByteVal);
          setNibblePart('high');
          // Move cursor to next byte
          if (cursorOffset < buffer.length - 1) {
            onSelectRange(cursorOffset + 1, cursorOffset + 1);
            scrollOffsetIntoView(cursorOffset + 1);
          }
        }
      }
    } else {
      // ASCII column editing
      if (e.key.length === 1) {
        e.preventDefault();
        const charCode = e.key.charCodeAt(0);
        onUpdateByte(cursorOffset, charCode);
        // Move cursor to next byte
        if (cursorOffset < buffer.length - 1) {
          onSelectRange(cursorOffset + 1, cursorOffset + 1);
          scrollOffsetIntoView(cursorOffset + 1);
        }
      }
    }
  };

  // Center target offset in viewport scroll
  const scrollOffsetIntoView = useCallback((offset: number) => {
    if (!containerRef.current) return;
    const targetRow = Math.floor(offset / BYTES_PER_ROW);
    const rowTop = targetRow * ROW_HEIGHT;
    const rowBottom = rowTop + ROW_HEIGHT;
    
    const viewTop = containerRef.current.scrollTop;
    const viewBottom = viewTop + containerHeight;

    if (rowTop < viewTop) {
      containerRef.current.scrollTop = rowTop - 20; // add small margin
    } else if (rowBottom > viewBottom) {
      containerRef.current.scrollTop = rowBottom - containerHeight + 20;
    }
  }, [containerHeight]);

  // Keep scroll aligned if target offset changes from outer component (e.g. GoTo / Search)
  useEffect(() => {
    if (cursorOffset !== null) {
      scrollOffsetIntoView(cursorOffset);
    }
  }, [cursorOffset, scrollOffsetIntoView]);

  // Search matches checking helpers
  const getSearchMatchIndex = (offset: number) => {
    for (let i = 0; i < searchResults.length; i++) {
      const match = searchResults[i];
      if (offset >= match.offset && offset < match.offset + match.length) {
        return i;
      }
    }
    return -1;
  };

  // Generate row elements
  const rows = useMemo(() => {
    const rowElems = [];
    
    for (let r = startRow; r < endRow; r++) {
      const rowOffset = r * BYTES_PER_ROW;
      if (rowOffset >= buffer.length) break;

      const bytes = [];
      const chars = [];

      for (let c = 0; c < BYTES_PER_ROW; c++) {
        const offset = rowOffset + c;
        if (offset < buffer.length) {
          const val = buffer[offset];
          
          // Determine status flags
          const isCursor = offset === cursorOffset;
          const isSelected = selectionBounds 
            ? (offset >= selectionBounds.start && offset <= selectionBounds.end)
            : false;
          
          const matchIdx = getSearchMatchIndex(offset);
          const isSearchMatch = matchIdx !== -1;
          const isCurrentSearchMatch = isSearchMatch && matchIdx === currentSearchIndex;

          let cellClass = 'byte-cell';
          if (isCursor) cellClass += ' active-cursor';
          if (isSelected) cellClass += ' selected';
          if (isCurrentSearchMatch) cellClass += ' search-match-current';
          else if (isSearchMatch) cellClass += ' search-match';
          if (val === 0) cellClass += ' zero-byte';

          // Formatting hex
          const hexString = val.toString(16).toUpperCase().padStart(2, '0');
          
          // Formatting character
          const isPrintable = val >= 32 && val <= 126;
          const charRepr = isPrintable ? String.fromCharCode(val) : '.';
          let charClass = 'char-cell';
          if (isCursor) charClass += ' active-cursor';
          if (isSelected) charClass += ' selected';
          if (isCurrentSearchMatch) charClass += ' search-match-current';
          else if (isSearchMatch) charClass += ' search-match';
          if (!isPrintable) charClass += ' non-printable';

          bytes.push(
            <span
              key={c}
              className={`${cellClass} ${c === 7 ? 'gap-right' : ''}`}
              onMouseDown={(e) => handleByteMouseDown(offset, 'hex', e)}
              onMouseEnter={() => handleByteMouseEnter(offset)}
            >
              {isCursor && activeColumn === 'hex' ? (
                <span className="cursor-wrapper">
                  <span className={`nibble-highlight ${nibblePart === 'high' ? 'left' : 'right'}`} />
                  {hexString}
                </span>
              ) : hexString}
            </span>
          );

          chars.push(
            <span
              key={c}
              className={`${charClass} ${c === 7 ? 'gap-right' : ''}`}
              onMouseDown={(e) => handleByteMouseDown(offset, 'ascii', e)}
              onMouseEnter={() => handleByteMouseEnter(offset)}
            >
              {charRepr}
            </span>
          );
        } else {
          // Empty padding cells for last row
          bytes.push(<span key={c} className={`byte-cell empty ${c === 7 ? 'gap-right' : ''}`}>--</span>);
          chars.push(<span key={c} className={`char-cell empty ${c === 7 ? 'gap-right' : ''}`}> </span>);
        }
      }

      // Address Offset formatting (8-digit hex)
      const addrHex = rowOffset.toString(16).toUpperCase().padStart(8, '0');

      rowElems.push(
        <div key={r} className="hex-row" style={{ height: ROW_HEIGHT }}>
          <span className="address-col">{addrHex}:</span>
          <div className="bytes-col">{bytes}</div>
          <div className="chars-col">{chars}</div>
        </div>
      );
    }
    
    return rowElems;
  }, [
    buffer, 
    startRow, 
    endRow, 
    cursorOffset, 
    selectionBounds, 
    searchResults, 
    currentSearchIndex, 
    activeColumn, 
    nibblePart, 
    isMouseDown
  ]);

  return (
    <div 
      className="hex-grid-container glass-panel"
      ref={containerRef}
      onScroll={handleScroll}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      title="Click inside grid to enable keyboard arrow navigation and editing"
    >
      <div className="hex-grid-headers">
        <div className="address-col header-lbl">Offset</div>
        <div className="bytes-col header-lbl">
          {Array.from({ length: 16 }).map((_, i) => (
            <span key={i} className={`header-byte ${i === 7 ? 'gap-right' : ''}`}>
              {i.toString(16).toUpperCase().padStart(2, '0')}
            </span>
          ))}
        </div>
        <div className="chars-col header-lbl">ASCII</div>
      </div>
      
      <div className="hex-viewport" style={{ height: totalHeight, position: 'relative' }}>
        <div 
          className="hex-visible-rows" 
          style={{ 
            transform: `translateY(${topPadding}px)`,
            paddingBottom: bottomPadding
          }}
        >
          {rows}
        </div>
      </div>

      <style>{`
        .hex-grid-container {
          flex: 1;
          display: flex;
          flex-direction: column;
          margin: 0 12px 12px 12px;
          overflow-y: auto;
          outline: none;
          font-family: var(--font-mono);
          font-size: 13px;
          padding: 8px 12px;
          user-select: none;
          background: rgba(12, 13, 18, 0.7);
        }
        .hex-grid-container:focus {
          border-color: var(--border-focus);
          box-shadow: 0 0 16px rgba(0, 242, 254, 0.1);
        }
        .hex-grid-headers {
          display: flex;
          flex-direction: row;
          border-bottom: 1px solid var(--border-color);
          padding-bottom: 6px;
          margin-bottom: 6px;
          font-weight: 600;
          color: var(--text-muted);
        }
        .header-lbl {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .header-byte {
          width: 28px;
          display: inline-block;
          text-align: center;
          margin-right: 4px;
        }
        .header-byte.gap-right {
          margin-right: 12px;
        }
        .hex-row {
          display: flex;
          flex-direction: row;
          align-items: center;
          font-variant-numeric: tabular-nums;
        }
        .address-col {
          width: 85px;
          color: var(--text-muted);
          flex-shrink: 0;
        }
        .bytes-col {
          display: flex;
          flex-direction: row;
          flex-shrink: 0;
        }
        .chars-col {
          display: flex;
          flex-direction: row;
          margin-left: 16px;
          flex-shrink: 0;
          border-left: 1px solid var(--border-color);
          padding-left: 12px;
          color: var(--text-secondary);
        }
        .byte-cell {
          width: 28px;
          margin-right: 4px;
          text-align: center;
          cursor: text;
          border-radius: 3px;
          padding: 1px 0;
          color: var(--text-primary);
          transition: background-color 0.1s;
        }
        .byte-cell.gap-right {
          margin-right: 12px;
        }
        .byte-cell.empty {
          color: var(--text-muted);
          opacity: 0.3;
          cursor: default;
        }
        .byte-cell.zero-byte {
          color: rgba(255, 255, 255, 0.25);
        }
        .char-cell {
          width: 12px;
          text-align: center;
          cursor: text;
          border-radius: 2px;
          padding: 1px 0;
          transition: background-color 0.1s;
        }
        .char-cell.gap-right {
          margin-right: 8px;
        }
        .char-cell.non-printable {
          color: var(--text-muted);
          opacity: 0.4;
        }
        .char-cell.empty {
          cursor: default;
        }
        
        /* Highlight States */
        .byte-cell:hover:not(.empty), .char-cell:hover:not(.empty) {
          background: var(--bg-item-hover);
        }
        .byte-cell.selected, .char-cell.selected {
          background: var(--selection-bg);
          color: var(--accent-cyan);
        }
        .byte-cell.active-cursor, .char-cell.active-cursor {
          outline: 1px solid var(--cursor-border);
          background: var(--cursor-bg);
        }
        .byte-cell.search-match, .char-cell.search-match {
          background: var(--search-match-bg);
          outline: 1px dashed rgba(255, 159, 28, 0.4);
        }
        .byte-cell.search-match-current, .char-cell.search-match-current {
          background: rgba(255, 159, 28, 0.45);
          outline: 1.5px solid var(--search-match-border);
          color: #fff;
          font-weight: 600;
        }

        /* Keyboard cursor nibble highlight */
        .cursor-wrapper {
          position: relative;
          display: inline-block;
          width: 100%;
          height: 100%;
        }
        .nibble-highlight {
          position: absolute;
          top: 0;
          bottom: 0;
          width: 50%;
          background: rgba(0, 242, 254, 0.3);
          pointer-events: none;
        }
        .nibble-highlight.left {
          left: 0;
        }
        .nibble-highlight.right {
          right: 0;
        }
      `}</style>
    </div>
  );
};
