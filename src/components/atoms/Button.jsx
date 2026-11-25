import React from 'react';

/**
 * Reusable Button Atom Component
 * @param {Object} props
 * @param {'default' | 'reset' | 'toggle'} [props.variant='default']
 * @param {Function} [props.onClick]
 * @param {React.ReactNode} props.children
 * @param {string} [props.className='']
 * @param {string} [props.title='']
 * @param {boolean} [props.disabled=false]
 */
export default function Button({
  variant = 'default',
  onClick,
  children,
  className = '',
  title = '',
  disabled = false,
  ...rest
}) {
  const getVariantClass = () => {
    switch (variant) {
      case 'reset':
        return 'btn-reset-view';
      case 'toggle':
        return 'theme-toggle-btn';
      default:
        return 'btn-default';
    }
  };

  return (
    <button
      className={`${getVariantClass()} ${className}`.trim()}
      onClick={onClick}
      title={title}
      disabled={disabled}
      {...rest}
    >
      {children}
    </button>
  );
}
