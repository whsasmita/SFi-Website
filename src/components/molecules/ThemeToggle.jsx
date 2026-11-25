import React from 'react';
import Button from '../atoms/Button.jsx';
import Icon from '../atoms/Icon.jsx';

/**
 * ThemeToggle Molecule Component
 * @param {Object} props
 * @param {'light' | 'dark'} props.theme
 * @param {Function} props.onToggle
 */
export default function ThemeToggle({ theme, onToggle }) {
  const isLight = theme === 'light';

  return (
    <Button
      variant="toggle"
      onClick={onToggle}
      title={`Switch to ${isLight ? 'Dark' : 'Light'} Mode`}
    >
      <Icon name={isLight ? 'moon' : 'sun'} size={13} />
      <span>{isLight ? 'Dark' : 'Light'}</span>
    </Button>
  );
}
