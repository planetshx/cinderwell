import React from 'react';

const BASE = import.meta.env.BASE_URL;

const PORTRAIT_MAP: Record<string, string> = {
  res_ali: 'portraits/res_ali.jpg',
  res_weixian: 'portraits/res_weixian.jpg',
  res_xiaoman: 'portraits/res_xiaoman.jpg',
  res_jingu: 'portraits/res_jingu.jpg',
  res_shidun: 'portraits/res_shidun.jpg',
  res_qingmai: 'portraits/res_qingmai.jpg',
  res_qiliang: 'portraits/res_qiliang.jpg',
  abyss_warden: 'portraits/abyss_warden.jpg',
  basalt_vanguard: 'portraits/basalt_vanguard.jpg',
  night_falcon: 'portraits/night_falcon.jpg',
  alley_sniper: 'portraits/alley_sniper.jpg',
  raven_hunter: 'portraits/raven_hunter.jpg',
  flame_bearer: 'portraits/flame_bearer.jpg',
  iron_bulwark: 'portraits/iron_bulwark.svg',
  vigil_cleric: 'portraits/vigil_cleric.svg',
  pure_mendicant: 'portraits/pure_mendicant.svg',
  ember_arcanist: 'portraits/ember_arcanist.svg',
  ash_pyromancer: 'portraits/ash_pyromancer.svg',
  char_warlock: 'portraits/char_warlock.svg',
  sunken_ferryman: 'portraits/alley_sniper.jpg',
  golem_artificer: 'portraits/abyss_warden.jpg',
  spore_channeler: 'portraits/flame_bearer.jpg',
};

export function getPortraitUrl(idOrCode: string): string {
  const rel = PORTRAIT_MAP[idOrCode] ?? 'portraits/iron_bulwark.svg';
  return `${BASE}${rel}`;
}

interface Props {
  idOrCode: string;
  alt: string;
  size?: number;
  star?: number;
  round?: boolean;
}

export const Portrait: React.FC<Props> = ({ idOrCode, alt, size = 54, star, round = false }) => {
  const starClass = star && star >= 5 ? 'star-5' : star && star >= 3 ? 'star-3' : star && star >= 2 ? 'star-2' : '';
  return (
    <div
      className={`portrait-frame ${starClass}`}
      style={{
        width: size,
        height: size,
        borderRadius: round ? '50%' : Math.max(6, Math.round(size * 0.16)),
      }}
    >
      <img src={getPortraitUrl(idOrCode)} alt={alt} />
    </div>
  );
};
