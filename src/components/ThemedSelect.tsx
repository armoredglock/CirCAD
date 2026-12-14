import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface ThemedSelectOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface ThemedSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ThemedSelectOption[];
  placeholder?: string;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
  searchable?: boolean;
  disabled?: boolean;
}

export const ThemedSelect: React.FC<ThemedSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  title,
  className = '',
  style,
  searchable,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxHeight: number;
    openUp: boolean;
  }>({ top: 0, left: 0, minWidth: 180, maxHeight: 320, openUp: false });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const showSearch = searchable ?? options.length >= 10;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.hint && opt.hint.toLowerCase().includes(q))
    );
  }, [options, query]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(340, openUp ? spaceAbove : spaceBelow));
    const minWidth = Math.max(rect.width, 190);
    const maxLeft = Math.max(8, window.innerWidth - Math.max(minWidth, 240) - 8);
    const left = Math.min(rect.left, maxLeft);
    setMenuPos({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.max(8, left),
      minWidth,
      maxHeight,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    setQuery('');
    const idx = Math.max(
      0,
      options.findIndex((o) => o.value === value && !o.disabled)
    );
    setHighlightIdx(idx);

    const handleDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleScrollOrResize = () => updatePosition();

    document.addEventListener('mousedown', handleDocMouseDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    const focusTimer = window.setTimeout(() => {
      if (showSearch) searchRef.current?.focus();
    }, 10);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleDocMouseDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, options, showSearch, value]);

  const selectOption = (opt: ThemedSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredOptions.length === 0) return;
      setHighlightIdx((i) => (i + 1) % filteredOptions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredOptions.length === 0) return;
      setHighlightIdx((i) => (i - 1 + filteredOptions.length) % filteredOptions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const opt = filteredOptions[highlightIdx];
      if (opt) selectOption(opt);
    }
  };

  const themeAttr = document.documentElement.getAttribute('data-theme') || 'light';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`cad-themed-select ${open ? 'open' : ''} ${className}`.trim()}
        style={style}
        onClick={() => !disabled && setOpen((o) => !o)}
        onKeyDown={handleKeyDown}
      >
        <span className="cad-themed-select-label">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={13}
          className="cad-themed-select-chevron"
          style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            data-theme={themeAttr}
            role="listbox"
            className="cad-themed-select-menu"
            style={{
              position: 'fixed',
              left: menuPos.left,
              top: menuPos.openUp ? undefined : menuPos.top,
              bottom: menuPos.openUp ? window.innerHeight - menuPos.top : undefined,
              minWidth: menuPos.minWidth,
              maxWidth: 'min(360px, 92vw)',
              maxHeight: menuPos.maxHeight,
              zIndex: 99999,
            }}
            onKeyDown={handleKeyDown}
          >
            {showSearch && (
              <div className="cad-themed-select-search">
                <Search size={12} style={{ color: 'var(--text-dim)', flexShrink: 0 }} />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  placeholder="Filter..."
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightIdx(0);
                  }}
                />
              </div>
            )}
            <div className="cad-themed-select-list">
              {filteredOptions.length === 0 ? (
                <div className="cad-themed-select-empty">No matching options</div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightIdx;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      className={`cad-themed-select-item ${isSelected ? 'selected' : ''} ${
                        isHighlighted ? 'highlighted' : ''
                      }`}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onClick={() => selectOption(opt)}
                    >
                      <span className="cad-themed-select-item-text">
                        <span>{opt.label}</span>
                        {opt.hint && <span className="cad-themed-select-hint">{opt.hint}</span>}
                      </span>
                      {isSelected && <Check size={13} className="cad-themed-select-check" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
