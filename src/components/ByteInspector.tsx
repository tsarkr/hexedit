import React, { useState, useEffect } from 'react';
import { Binary, HelpCircle, Activity } from 'lucide-react';

interface ByteInspectorProps {
  buffer: Uint8Array;
  cursorOffset: number | null;
  selectionBounds: { start: number; end: number; length: number } | null;
  onUpdateByte: (offset: number, value: number) => void;
  onUpdateBytes?: (offset: number, values: number[]) => void;
}

export const ByteInspector: React.FC<ByteInspectorProps> = ({
  buffer,
  cursorOffset,
  selectionBounds,
  onUpdateByte,
}) => {
  const [littleEndian, setLittleEndian] = useState(true);
  
  // Local edit states for updating values
  const [editValues, setEditValues] = useState<Record<string, string>>({});

  // Reset local inputs when cursor moves
  useEffect(() => {
    setEditValues({});
  }, [cursorOffset]);

  if (cursorOffset === null) {
    return (
      <div className="inspector-container glass-panel empty-state">
        <HelpCircle size={48} className="empty-icon" />
        <h3>No Selection</h3>
        <p>Select a byte in the grid to inspect and edit its decoded properties.</p>
      </div>
    );
  }

  // Safe byte reader
  const getBytes = (startOffset: number, count: number): Uint8Array => {
    const bytes = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const idx = startOffset + i;
      bytes[i] = idx < buffer.length ? buffer[idx] : 0;
    }
    return bytes;
  };

  // Setup DataView
  const rawBytes8 = getBytes(cursorOffset, 8);
  const dataView = new DataView(rawBytes8.buffer);

  // Decoded values
  const int8 = dataView.getInt8(0);
  const uint8 = dataView.getUint8(0);
  
  const int16 = dataView.getInt16(0, littleEndian);
  const uint16 = dataView.getUint16(0, littleEndian);
  
  const int32 = dataView.getInt32(0, littleEndian);
  const uint32 = dataView.getUint32(0, littleEndian);
  
  // BigInt handling (safer representation)
  let int64Str = 'N/A';
  let uint64Str = 'N/A';
  try {
    int64Str = dataView.getBigInt64(0, littleEndian).toString();
    uint64Str = dataView.getBigUint64(0, littleEndian).toString();
  } catch (e) {
    // browser compatibility fallback (should work in all modern environments)
  }

  const float32 = dataView.getFloat32(0, littleEndian);
  const float64 = dataView.getFloat64(0, littleEndian);

  // Binary representation of 1st byte
  const binaryStr = uint8.toString(2).padStart(8, '0');

  // Character representation
  const asciiChar = uint8 >= 32 && uint8 <= 126 ? String.fromCharCode(uint8) : '.';

  // Handle value editing
  const handleEditChange = (key: string, val: string) => {
    setEditValues(prev => ({ ...prev, [key]: val }));
  };

  const writeBytes = (offset: number, values: number[]) => {
    values.forEach((v, index) => {
      onUpdateByte(offset + index, v & 0xFF);
    });
  };

  const handleEditSubmit = (key: string) => {
    const valStr = editValues[key];
    if (valStr === undefined || valStr.trim() === '') return;

    try {
      const tempBuffer = new ArrayBuffer(8);
      const tempView = new DataView(tempBuffer);

      if (key === 'int8' || key === 'uint8') {
        const val = parseInt(valStr, 10);
        if (!isNaN(val) && val >= -128 && val <= 255) {
          onUpdateByte(cursorOffset, val);
        }
      } else if (key === 'int16') {
        const val = parseInt(valStr, 10);
        if (!isNaN(val)) {
          tempView.setInt16(0, val, littleEndian);
          writeBytes(cursorOffset, [tempView.getUint8(0), tempView.getUint8(1)]);
        }
      } else if (key === 'uint16') {
        const val = parseInt(valStr, 10);
        if (!isNaN(val)) {
          tempView.setUint16(0, val, littleEndian);
          writeBytes(cursorOffset, [tempView.getUint8(0), tempView.getUint8(1)]);
        }
      } else if (key === 'int32') {
        const val = parseInt(valStr, 10);
        if (!isNaN(val)) {
          tempView.setInt32(0, val, littleEndian);
          writeBytes(cursorOffset, Array.from(new Uint8Array(tempBuffer, 0, 4)));
        }
      } else if (key === 'uint32') {
        const val = parseInt(valStr, 10);
        if (!isNaN(val)) {
          tempView.setUint32(0, val, littleEndian);
          writeBytes(cursorOffset, Array.from(new Uint8Array(tempBuffer, 0, 4)));
        }
      } else if (key === 'float32') {
        const val = parseFloat(valStr);
        if (!isNaN(val)) {
          tempView.setFloat32(0, val, littleEndian);
          writeBytes(cursorOffset, Array.from(new Uint8Array(tempBuffer, 0, 4)));
        }
      } else if (key === 'float64') {
        const val = parseFloat(valStr);
        if (!isNaN(val)) {
          tempView.setFloat64(0, val, littleEndian);
          writeBytes(cursorOffset, Array.from(new Uint8Array(tempBuffer, 0, 8)));
        }
      } else if (key === 'binary') {
        const clean = valStr.replace(/[^01]/g, '');
        if (clean.length === 8) {
          const val = parseInt(clean, 2);
          onUpdateByte(cursorOffset, val);
        }
      } else if (key === 'ascii') {
        if (valStr.length > 0) {
          const charCode = valStr.charCodeAt(0);
          onUpdateByte(cursorOffset, charCode);
        }
      }
    } catch (err) {
      // Ignore conversion errors
    }

    // Reset edit state to show decoded state again
    setEditValues(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleKeyPress = (e: React.KeyboardEvent, key: string) => {
    if (e.key === 'Enter') {
      handleEditSubmit(key);
    }
  };

  return (
    <div className="inspector-container glass-panel">
      {/* Header Info */}
      <div className="inspector-header">
        <div className="flex-row align-center gap-6">
          <Activity size={16} className="inspector-title-icon" />
          <h3>Byte Inspector</h3>
        </div>
        <div className="selection-stats">
          <div className="stat-row">
            <span className="stat-lbl">Offset</span>
            <span className="stat-val font-mono">
              0x{cursorOffset.toString(16).toUpperCase().padStart(8, '0')} ({cursorOffset})
            </span>
          </div>
          {selectionBounds && selectionBounds.length > 1 && (
            <div className="stat-row">
              <span className="stat-lbl">Selection</span>
              <span className="stat-val font-mono">
                {selectionBounds.start} - {selectionBounds.end} ({selectionBounds.length} bytes)
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="divider-h" />

      {/* Endianness Select */}
      <div className="endian-control flex-row align-center justify-between">
        <span className="lbl">Endianness</span>
        <div className="segmented-control flex-row">
          <button 
            type="button"
            className={littleEndian ? 'active' : ''} 
            onClick={() => setLittleEndian(true)}
          >
            Little
          </button>
          <button 
            type="button"
            className={!littleEndian ? 'active' : ''} 
            onClick={() => setLittleEndian(false)}
          >
            Big
          </button>
        </div>
      </div>

      <div className="divider-h" />

      {/* Decoded Table */}
      <div className="inspector-table">
        {/* Row 8-bit */}
        <div className="inspect-row">
          <span className="type">8-bit Signed (Int8)</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.int8 !== undefined ? editValues.int8 : int8}
            onChange={(e) => handleEditChange('int8', e.target.value)}
            onBlur={() => handleEditSubmit('int8')}
            onKeyDown={(e) => handleKeyPress(e, 'int8')}
          />
        </div>
        <div className="inspect-row">
          <span className="type">8-bit Unsigned (Uint8)</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.uint8 !== undefined ? editValues.uint8 : uint8}
            onChange={(e) => handleEditChange('uint8', e.target.value)}
            onBlur={() => handleEditSubmit('uint8')}
            onKeyDown={(e) => handleKeyPress(e, 'uint8')}
          />
        </div>

        <div className="divider-h-thin" />

        {/* Row 16-bit */}
        <div className="inspect-row">
          <span className="type">16-bit Signed (Int16)</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.int16 !== undefined ? editValues.int16 : int16}
            onChange={(e) => handleEditChange('int16', e.target.value)}
            onBlur={() => handleEditSubmit('int16')}
            onKeyDown={(e) => handleKeyPress(e, 'int16')}
          />
        </div>
        <div className="inspect-row">
          <span className="type">16-bit Unsigned (Uint16)</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.uint16 !== undefined ? editValues.uint16 : uint16}
            onChange={(e) => handleEditChange('uint16', e.target.value)}
            onBlur={() => handleEditSubmit('uint16')}
            onKeyDown={(e) => handleKeyPress(e, 'uint16')}
          />
        </div>

        <div className="divider-h-thin" />

        {/* Row 32-bit */}
        <div className="inspect-row">
          <span className="type">32-bit Signed (Int32)</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.int32 !== undefined ? editValues.int32 : int32}
            onChange={(e) => handleEditChange('int32', e.target.value)}
            onBlur={() => handleEditSubmit('int32')}
            onKeyDown={(e) => handleKeyPress(e, 'int32')}
          />
        </div>
        <div className="inspect-row">
          <span className="type">32-bit Unsigned (Uint32)</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.uint32 !== undefined ? editValues.uint32 : uint32}
            onChange={(e) => handleEditChange('uint32', e.target.value)}
            onBlur={() => handleEditSubmit('uint32')}
            onKeyDown={(e) => handleKeyPress(e, 'uint32')}
          />
        </div>

        <div className="divider-h-thin" />

        {/* Row 64-bit */}
        <div className="inspect-row">
          <span className="type">64-bit Signed (Int64)</span>
          <input
            type="text"
            className="inspect-input"
            value={int64Str}
            readOnly
          />
        </div>
        <div className="inspect-row">
          <span className="type">64-bit Unsigned (Uint64)</span>
          <input
            type="text"
            className="inspect-input"
            value={uint64Str}
            readOnly
          />
        </div>

        <div className="divider-h-thin" />

        {/* Row Float/Double */}
        <div className="inspect-row">
          <span className="type">32-bit Float</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.float32 !== undefined ? editValues.float32 : float32.toExponential(4).replace(/e\+0/, 'e')}
            onChange={(e) => handleEditChange('float32', e.target.value)}
            onBlur={() => handleEditSubmit('float32')}
            onKeyDown={(e) => handleKeyPress(e, 'float32')}
          />
        </div>
        <div className="inspect-row">
          <span className="type">64-bit Double</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.float64 !== undefined ? editValues.float64 : float64.toExponential(6).replace(/e\+0/, 'e')}
            onChange={(e) => handleEditChange('float64', e.target.value)}
            onBlur={() => handleEditSubmit('float64')}
            onKeyDown={(e) => handleKeyPress(e, 'float64')}
          />
        </div>

        <div className="divider-h-thin" />

        {/* Row Binary */}
        <div className="inspect-row">
          <span className="type flex-row align-center gap-4">
            <Binary size={12} />
            <span>Binary (8-bit)</span>
          </span>
          <input
            type="text"
            className="inspect-input font-mono"
            value={editValues.binary !== undefined ? editValues.binary : binaryStr}
            onChange={(e) => handleEditChange('binary', e.target.value)}
            onBlur={() => handleEditSubmit('binary')}
            onKeyDown={(e) => handleKeyPress(e, 'binary')}
            maxLength={8}
          />
        </div>

        {/* Row ASCII */}
        <div className="inspect-row">
          <span className="type">ASCII Character</span>
          <input
            type="text"
            className="inspect-input"
            value={editValues.ascii !== undefined ? editValues.ascii : asciiChar}
            onChange={(e) => handleEditChange('ascii', e.target.value)}
            onBlur={() => handleEditSubmit('ascii')}
            onKeyDown={(e) => handleKeyPress(e, 'ascii')}
            maxLength={1}
          />
        </div>
      </div>

      {/* Inline styles for ByteInspector */}
      <style>{`
        .inspector-container {
          flex: none;
          width: 320px;
          display: flex;
          flex-direction: column;
          padding: 16px;
          margin: 0 12px 12px 0;
          overflow-y: auto;
        }
        .inspector-container.empty-state {
          justify-content: center;
          align-items: center;
          text-align: center;
          color: var(--text-muted);
          gap: 12px;
        }
        .empty-icon {
          opacity: 0.3;
          stroke-width: 1.5;
        }
        .inspector-container.empty-state h3 {
          color: var(--text-secondary);
        }
        .inspector-header h3 {
          font-size: 15px;
          font-weight: 600;
          color: var(--text-primary);
        }
        .inspector-title-icon {
          color: var(--accent-cyan);
        }
        .selection-stats {
          margin-top: 12px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .stat-row {
          display: flex;
          justify-content: space-between;
          font-size: 11px;
        }
        .stat-lbl {
          color: var(--text-muted);
        }
        .stat-val {
          color: var(--text-secondary);
        }
        .font-mono {
          font-family: var(--font-mono);
        }
        .divider-h {
          height: 1px;
          background: var(--border-color);
          margin: 12px 0;
        }
        .divider-h-thin {
          height: 1px;
          background: rgba(255, 255, 255, 0.03);
          margin: 6px 0;
        }
        .endian-control .lbl {
          font-size: 13px;
          font-weight: 500;
          color: var(--text-secondary);
        }
        .segmented-control {
          background: rgba(0, 0, 0, 0.2);
          border: 1px solid var(--border-color);
          border-radius: 6px;
          padding: 2px;
        }
        .segmented-control button {
          border: none;
          background: transparent;
          font-size: 11px;
          padding: 3px 10px;
          border-radius: 4px;
        }
        .segmented-control button.active {
          background: var(--bg-item-active);
          color: var(--accent-cyan);
          font-weight: 600;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
        }
        .inspector-table {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .inspect-row {
          display: flex;
          flex-direction: row;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
        }
        .inspect-row .type {
          color: var(--text-secondary);
        }
        .inspect-input {
          width: 140px;
          padding: 3px 6px;
          font-size: 11px;
          text-align: right;
          font-family: var(--font-mono);
          background: rgba(0, 0, 0, 0.2);
          border: 1px solid rgba(255, 255, 255, 0.05);
          border-radius: 4px;
        }
        .inspect-input:focus {
          border-color: var(--border-focus);
          background: rgba(0, 0, 0, 0.4);
        }
        .inspect-input[readonly] {
          color: var(--text-muted);
          background: transparent;
          border-color: transparent;
          cursor: default;
        }
      `}</style>
    </div>
  );
};
