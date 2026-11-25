import React from 'react';

/**
 * Reusable Input Atom Component
 * @param {Object} props
 * @param {string} [props.value]
 * @param {Function} props.onChange
 * @param {string} [props.placeholder='']
 * @param {string} [props.className='']
 * @param {boolean} [props.disabled=false]
 * @param {Function} [props.onKeyDown]
 * @param {Function} [props.onFocus]
 * @param {Function} [props.onBlur]
 */
export default function Input({
  value,
  onChange,
  placeholder = '',
  className = '',
  disabled = false,
  onKeyDown,
  onFocus,
  onBlur,
  ...rest
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`gis-input ${className}`.trim()}
      disabled={disabled}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
      {...rest}
    />
  );
}
