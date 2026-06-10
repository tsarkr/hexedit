import { useState, useCallback, useMemo } from 'react';

// Default mock buffer: PNG header + some text and binary sequences to make it look interesting
const createDefaultBuffer = (): Uint8Array => {
  const header = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, // PNG Signature
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, // IHDR header length and chunk type
    0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x03, 0x00, // Width 1024, Height 768
    0x08, 0x06, 0x00, 0x00, 0x00, 0xad, 0xbcb, 0x77, // Bit depth, color type, compression, filter, interlace, CRC
  ]);
  
  const textMsg = new TextEncoder().encode(
    "Welcome to HextEdit! This is a professional-grade web-based Hexadecimal Editor. " +
    "You can drag and drop any file here to inspect and edit its raw bytes, view details in " +
    "the Byte Inspector, search for text/hex patterns, and use undo/redo features."
  );
  
  const buffer = new Uint8Array(header.length + textMsg.length + 64);
  buffer.set(header, 0);
  buffer.set(textMsg, header.length);
  
  // Fill the rest with some random-looking test binary values
  let offset = header.length + textMsg.length;
  for (let i = 0; i < 64; i++) {
    buffer[offset + i] = (i * 17) % 256;
  }
  
  return buffer;
};

export interface SearchResult {
  offset: number;
  length: number;
}

export const useHexEditor = () => {
  const [buffer, setBuffer] = useState<Uint8Array>(() => createDefaultBuffer());
  const [fileName, setFileName] = useState<string>("sample_image.png");
  const [cursorOffset, setCursorOffset] = useState<number | null>(0);
  const [selectionEnd, setSelectionEnd] = useState<number | null>(0);
  
  // History for Undo/Redo (limit to 50 states)
  const [undoStack, setUndoStack] = useState<Uint8Array[]>([]);
  const [redoStack, setRedoStack] = useState<Uint8Array[]>([]);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchType, setSearchType] = useState<'text' | 'hex'>("text");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [currentSearchIndex, setCurrentSearchIndex] = useState<number>(-1);

  // Load a new file buffer
  const loadFile = useCallback((fileBuffer: Uint8Array, name: string) => {
    setBuffer(fileBuffer);
    setFileName(name);
    setCursorOffset(0);
    setSelectionEnd(0);
    setUndoStack([]);
    setRedoStack([]);
    setSearchQuery("");
    setSearchResults([]);
    setCurrentSearchIndex(-1);
  }, []);

  // Modify a byte in the buffer at a specific offset
  const updateByte = useCallback((offset: number, value: number) => {
    if (offset < 0 || offset >= buffer.length) return;
    
    // Save current state to undo stack
    setUndoStack((prev) => {
      const newStack = [...prev, new Uint8Array(buffer)];
      if (newStack.length > 50) newStack.shift(); // Limit history
      return newStack;
    });
    
    // Clear redo stack on new operation
    setRedoStack([]);
    
    setBuffer((prev) => {
      const next = new Uint8Array(prev);
      next[offset] = value;
      return next;
    });
  }, [buffer]);

  // Undo
  const undo = useCallback(() => {
    if (undoStack.length === 0) return;
    
    const prevBuffer = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, prev.length - 1));
    setRedoStack((prev) => [...prev, new Uint8Array(buffer)]);
    setBuffer(prevBuffer);
  }, [undoStack, buffer]);

  // Redo
  const redo = useCallback(() => {
    if (redoStack.length === 0) return;
    
    const nextBuffer = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, prev.length - 1));
    setUndoStack((prev) => [...prev, new Uint8Array(buffer)]);
    setBuffer(nextBuffer);
  }, [redoStack, buffer]);

  // Handle selections
  const selectRange = useCallback((start: number | null, end: number | null) => {
    setCursorOffset(start);
    setSelectionEnd(end === null ? start : end);
  }, []);

  // Compute Selection Bounds
  const selectionBounds = useMemo(() => {
    if (cursorOffset === null) return null;
    const start = Math.min(cursorOffset, selectionEnd ?? cursorOffset);
    const end = Math.max(cursorOffset, selectionEnd ?? cursorOffset);
    return { start, end, length: end - start + 1 };
  }, [cursorOffset, selectionEnd]);

  // Search logic
  const executeSearch = useCallback((query: string, type: 'text' | 'hex') => {
    setSearchQuery(query);
    setSearchType(type);
    
    if (!query) {
      setSearchResults([]);
      setCurrentSearchIndex(-1);
      return;
    }
    
    let searchPattern: Uint8Array | null = null;
    
    if (type === 'text') {
      searchPattern = new TextEncoder().encode(query);
    } else {
      // Hex search: parse e.g. "89 50" or "8950"
      const cleanHex = query.replace(/[^0-9a-fA-F]/g, '');
      if (cleanHex.length === 0 || cleanHex.length % 2 !== 0) {
        setSearchResults([]);
        setCurrentSearchIndex(-1);
        return;
      }
      const bytes = new Uint8Array(cleanHex.length / 2);
      for (let i = 0; i < cleanHex.length; i += 2) {
        bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
      }
      searchPattern = bytes;
    }

    if (!searchPattern || searchPattern.length === 0) {
      setSearchResults([]);
      setCurrentSearchIndex(-1);
      return;
    }

    const matches: SearchResult[] = [];
    const patternLen = searchPattern.length;
    const limit = buffer.length - patternLen + 1;
    
    for (let i = 0; i < limit; i++) {
      let isMatch = true;
      for (let j = 0; j < patternLen; j++) {
        if (buffer[i + j] !== searchPattern[j]) {
          isMatch = false;
          break;
        }
      }
      if (isMatch) {
        matches.push({ offset: i, length: patternLen });
      }
    }

    setSearchResults(matches);
    if (matches.length > 0) {
      setCurrentSearchIndex(0);
      setCursorOffset(matches[0].offset);
      setSelectionEnd(matches[0].offset + matches[0].length - 1);
    } else {
      setCurrentSearchIndex(-1);
    }
  }, [buffer]);

  const goToNextMatch = useCallback(() => {
    if (searchResults.length === 0) return;
    const nextIndex = (currentSearchIndex + 1) % searchResults.length;
    setCurrentSearchIndex(nextIndex);
    const match = searchResults[nextIndex];
    setCursorOffset(match.offset);
    setSelectionEnd(match.offset + match.length - 1);
  }, [searchResults, currentSearchIndex]);

  const goToPrevMatch = useCallback(() => {
    if (searchResults.length === 0) return;
    const prevIndex = (currentSearchIndex - 1 + searchResults.length) % searchResults.length;
    setCurrentSearchIndex(prevIndex);
    const match = searchResults[prevIndex];
    setCursorOffset(match.offset);
    setSelectionEnd(match.offset + match.length - 1);
  }, [searchResults, currentSearchIndex]);

  // Go to offset
  const goToOffset = useCallback((targetOffset: number) => {
    if (targetOffset < 0 || targetOffset >= buffer.length) return false;
    setCursorOffset(targetOffset);
    setSelectionEnd(targetOffset);
    return true;
  }, [buffer.length]);

  return {
    buffer,
    fileName,
    cursorOffset,
    selectionEnd,
    selectionBounds,
    undoStack,
    redoStack,
    searchQuery,
    searchType,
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
  };
};
