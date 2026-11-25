import React from 'react';

/**
 * Reusable Badge Atom Component
 * @param {Object} props
 * @param {'brand' | 'hazard' | 'shelter' | 'prov'} [props.variant='brand']
 * @param {React.ReactNode} props.children
 * @param {string} [props.className='']
 */
export default function Badge({
  variant = 'brand',
  children,
  className = '',
}) {
  const getBadgeClass = () => {
    switch (variant) {
      case 'brand':
        return 'brand-badge';
      case 'hazard':
        return 'popup-badge hazard';
      case 'shelter':
        return 'popup-badge shelter';
      default:
        return 'brand-badge';
    }
  };

  return (
    <span className={`${getBadgeClass()} ${className}`.trim()}>
      {children}
    </span>
  );
}
