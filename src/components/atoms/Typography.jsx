import React from 'react';

/**
 * Reusable Typography Atom Component
 * @param {Object} props
 * @param {'title' | 'section-title' | 'mono' | 'muted' | 'dim'} [props.variant='muted']
 * @param {React.ReactNode} props.children
 * @param {string} [props.className='']
 * @param {React.ElementType} [props.as]
 */
export default function Typography({
  variant = 'muted',
  children,
  className = '',
  as: Component = 'span',
  ...rest
}) {
  const getStyleClass = () => {
    switch (variant) {
      case 'title':
        return 'brand-title';
      case 'section-title':
        return 'section-title';
      case 'mono':
        return 'typography-mono';
      case 'muted':
        return 'typography-muted';
      case 'dim':
        return 'typography-dim';
      default:
        return '';
    }
  };

  return (
    <Component className={`${getStyleClass()} ${className}`.trim()} {...rest}>
      {children}
    </Component>
  );
}
