import React, { useState, useRef } from 'react';
import { formatNumber } from '../../utils/formatters';

export interface CurrencyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: number | undefined | null;
  onChange: (value: number) => void;
  allowZero?: boolean;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  allowZero = false,
  placeholder,
  className,
  onKeyDown,
  onBlur,
  onFocus,
  ...rest
}) => {
  const formatVal = (num: number | undefined | null): string => {
    if (num === null || num === undefined || isNaN(num)) {
      return allowZero ? '0' : '';
    }
    if (num === 0) {
      return allowZero ? '0' : '';
    }
    return formatNumber(num);
  };

  const [displayValue, setDisplayValue] = useState<string>(() => formatVal(value));
  const [prevValue, setPrevValue] = useState<number | undefined | null>(value);
  const [prevAllowZero, setPrevAllowZero] = useState<boolean>(allowZero);
  const inputRef = useRef<HTMLInputElement>(null);

  // Synchronize when value changes externally
  if (value !== prevValue || allowZero !== prevAllowZero) {
    setPrevValue(value);
    setPrevAllowZero(allowZero);
    const cleanCurrent = displayValue.replace(/\D/g, '');
    const currentNum = cleanCurrent ? parseInt(cleanCurrent, 10) : 0;
    const targetNum = value ?? 0;
    if (currentNum !== targetNum || (targetNum === 0 && displayValue !== formatVal(targetNum))) {
      setDisplayValue(formatVal(value));
    }
  }

  const processChange = (raw: string, cursorPosition: number) => {
    const digitsBefore = raw.slice(0, cursorPosition).replace(/\D/g, '').length;
    const digitsOnly = raw.replace(/\D/g, '');
    const num = digitsOnly ? parseInt(digitsOnly, 10) : 0;

    let formatted = '';
    if (digitsOnly) {
      if (num === 0) {
        formatted = allowZero ? '0' : '';
      } else {
        formatted = formatNumber(num);
      }
    } else {
      formatted = '';
    }

    setDisplayValue(formatted);
    onChange(num);

    requestAnimationFrame(() => {
      if (!inputRef.current) return;
      let newCursor = 0;
      let counted = 0;
      for (let i = 0; i < formatted.length; i++) {
        if (counted >= digitsBefore) break;
        if (/\d/.test(formatted[i])) {
          counted++;
        }
        newCursor = i + 1;
      }
      inputRef.current.setSelectionRange(newCursor, newCursor);
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    processChange(input.value, input.selectionStart ?? input.value.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      const input = e.currentTarget;
      const { selectionStart, selectionEnd, value: curVal } = input;
      if (selectionStart === selectionEnd && selectionStart !== null && selectionStart > 1) {
        if (curVal[selectionStart - 1] === '.') {
          e.preventDefault();
          const newVal = curVal.slice(0, selectionStart - 2) + curVal.slice(selectionStart);
          processChange(newVal, selectionStart - 2);
          return;
        }
      }
    }
    if (onKeyDown) {
      onKeyDown(e);
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (allowZero && (!displayValue || displayValue === '')) {
      setDisplayValue('0');
      onChange(0);
    }
    if (onBlur) {
      onBlur(e);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (displayValue === '0' && !allowZero) {
      setDisplayValue('');
    }
    if (onFocus) {
      onFocus(e);
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      onFocus={handleFocus}
      placeholder={placeholder}
      className={className}
      {...rest}
    />
  );
};
