import React from 'react';
import { ENEMY_BY_ID } from '../game/data';
import type { ClassId } from '../game/types';

export const HeroSprite: React.FC<{ classId: ClassId; size?: number }> = ({ classId, size = 46 }) => {
  if (classId === 'shield') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <path d="M18 56 L22 28 L38 28 L42 56 Z" fill="#3a4248" stroke="#80929e" strokeWidth="2" />
        <path d="M23 16 C23 10 37 10 37 16 L37 26 L23 26 Z" fill="#525d66" stroke="#b8c4cc" strokeWidth="2" />
        <rect x="27" y="18" width="9" height="3" rx="1" fill="#f09c4a" />
        <path d="M36 22 L52 25 L50 50 L43 56 L36 50 Z" fill="#2c3338" stroke="#d8c7a3" strokeWidth="2.5" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <circle cx="32" cy="32" r="22" fill="#2c3033" stroke="#d66a2c" strokeWidth="2" />
    </svg>
  );
};

export const EnemySprite: React.FC<{ enemyId: string; isBoss?: boolean; isElite?: boolean; size?: number }> = ({
  enemyId,
  isBoss,
  isElite,
  size = 48,
}) => {
  const def = ENEMY_BY_ID[enemyId] as { sprite?: string } | undefined;
  const kind = isBoss || enemyId === 'B01' ? 'boss' : def?.sprite ?? 'crawler';
  const strokeMain = isElite ? '#f0a64f' : '#859099';

  if (kind === 'boss') {
    return (
      <svg width={size} height={size} viewBox="0 0 72 72" fill="none">
        <circle cx="36" cy="36" r="32" fill="#b33a2d" fillOpacity="0.18" />
        <path d="M16 66 L22 24 C26 12 46 10 52 24 L58 66 Z" fill="#231c1d" stroke="#b33a2d" strokeWidth="2.5" />
        <circle cx="30" cy="26" r="3" fill="#ff7363" />
        <circle cx="40" cy="26" r="3" fill="#ff7363" />
        <path d="M18 44 L8 22 C8 14 18 12 20 19" stroke="#d8c7a3" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <rect x="6" y="25" width="9" height="12" rx="2" fill="#141516" stroke="#e05a4b" strokeWidth="2" />
      </svg>
    );
  }

  if (kind === 'wraith') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {isElite && <circle cx="32" cy="32" r="26" fill="#d66a2c" fillOpacity="0.18" />}
        <path d="M18 54 Q22 36 20 22 C20 11 44 11 44 22 Q42 36 48 54 L39 48 L32 55 L25 48 Z" fill="#232930" stroke={strokeMain} strokeWidth="2.2" />
        <ellipse cx="27" cy="25" rx="3" ry="4" fill="#7cc4ff" />
        <ellipse cx="37" cy="25" rx="3" ry="4" fill="#7cc4ff" />
        <path d="M26 36 Q32 32 38 36" stroke="#7cc4ff" strokeWidth="1.8" strokeOpacity="0.7" fill="none" />
      </svg>
    );
  }

  if (kind === 'armored') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {isElite && <circle cx="32" cy="32" r="26" fill="#d66a2c" fillOpacity="0.18" />}
        <path d="M14 54 L18 22 L32 14 L46 22 L50 54 Z" fill="#2e3338" stroke={strokeMain} strokeWidth="2.5" />
        <rect x="22" y="24" width="20" height="5" rx="1.5" fill="#121416" />
        <rect x="25" y="25.5" width="5" height="2" fill="#e05a4b" />
        <rect x="34" y="25.5" width="5" height="2" fill="#e05a4b" />
        <path d="M12 34 L22 32 L22 52 L14 54 Z" fill="#3e464d" stroke="#d8c7a3" strokeWidth="1.8" />
      </svg>
    );
  }

  if (kind === 'sniper') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {isElite && <circle cx="32" cy="32" r="26" fill="#d66a2c" fillOpacity="0.18" />}
        <path d="M20 54 L24 24 L40 24 L46 54 Z" fill="#26282b" stroke={strokeMain} strokeWidth="2.2" />
        <path d="M22 24 L32 11 L42 24 Z" fill="#34383d" stroke={strokeMain} strokeWidth="2" />
        <circle cx="29" cy="21" r="2.2" fill="#f09c4a" />
        <line x1="8" y1="32" x2="34" y2="35" stroke="#d8c7a3" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M16 23 Q10 33 16 42" stroke="#e05a4b" strokeWidth="2.2" fill="none" />
      </svg>
    );
  }

  if (kind === 'serpent') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {isElite && <circle cx="32" cy="32" r="26" fill="#d66a2c" fillOpacity="0.18" />}
        <path d="M46 54 C54 42 40 36 42 24 C44 15 30 12 22 19 C15 25 18 35 28 36 C36 37 22 48 16 54" stroke={strokeMain} strokeWidth="8" strokeLinecap="round" fill="none" />
        <path d="M46 54 C54 42 40 36 42 24 C44 15 30 12 22 19" stroke="#2c332e" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <circle cx="24" cy="22" r="2.5" fill="#ff6b5b" />
        <path d="M16 25 L10 29 M16 25 L12 23" stroke="#e05a4b" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  // crawler (insects / rats)
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      {isElite && <circle cx="32" cy="32" r="26" fill="#d66a2c" fillOpacity="0.18" />}
      <ellipse cx="34" cy="40" rx="18" ry="12" fill="#2a2d30" stroke={strokeMain} strokeWidth="2.2" />
      <circle cx="22" cy="37" r="2.5" fill="#e05a4b" />
      <circle cx="29" cy="35" r="2.5" fill="#e05a4b" />
      <path d="M18 48 L12 54 M28 50 L24 56 M40 50 L44 56 M48 46 L54 52" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
};
