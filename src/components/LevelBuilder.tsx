import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FolderOpen,
  Hand,
  Home,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { BIOMES, BIOME_ORDER, createStarterCustomLevel } from '../game/levels';
import { drawWeaponSprite } from '../game/renderer';
import type {
  BiomeId,
  CustomLevelJSON,
  CustomPlaceable,
  PlaceableKind,
  WeaponId,
} from '../game/types';

interface LevelBuilderProps {
  initialLevel: CustomLevelJSON;
  savedLevels: CustomLevelJSON[];
  onChangeDraft: (lvl: CustomLevelJSON) => void;
  onSaveLevel: (lvl: CustomLevelJSON) => void;
  onDeleteLevel: (id: string) => void;
  onPlaytest: (lvl: CustomLevelJSON) => void;
  onExit: () => void;
}

type ToolId = PlaceableKind | 'erase' | 'pan';
type PaletteTab = 'terrain' | 'loot' | 'enemies';

interface ToolDef {
  id: PlaceableKind;
  label: string;
  short: string;
  color: string;
  w: number;
  h: number;
  unique?: boolean;
  tab: PaletteTab;
}

const GRID = 40;
const WORLD_HEIGHT = 720;

const TOOLS: ToolDef[] = [
  // Terrain & Mechanics
  { id: 'ground', label: 'Ground Block', short: 'Ground', color: '#39be58', w: 200, h: 120, tab: 'terrain' },
  { id: 'platform', label: 'Stone Ledge', short: 'Ledge', color: '#94a3b8', w: 160, h: 28, tab: 'terrain' },
  { id: 'crumble', label: 'Crumble Tile', short: 'Crumble', color: '#d97706', w: 120, h: 22, tab: 'terrain' },
  { id: 'moving', label: 'Moving Ledge', short: 'Mover X', color: '#0ea5e9', w: 136, h: 22, tab: 'terrain' },
  { id: 'moving_y', label: 'Vertical Lift', short: 'Lift Y', color: '#0284c7', w: 120, h: 22, tab: 'terrain' },
  { id: 'bridge', label: 'Blast Bridge', short: 'Bridge', color: '#f97316', w: 160, h: 24, tab: 'terrain' },
  { id: 'conveyor', label: 'Conveyor Belt', short: 'Belt', color: '#475569', w: 200, h: 26, tab: 'terrain' },
  { id: 'turret', label: 'Bunker Turret', short: 'Turret', color: '#b91c1c', w: 48, h: 40, tab: 'enemies' },
  { id: 'spring', label: 'Jump Pad', short: 'Pad', color: '#38bdf8', w: 48, h: 40, tab: 'terrain' },
  { id: 'spike', label: 'Spikes', short: 'Spikes', color: '#64748b', w: 68, h: 40, tab: 'terrain' },
  { id: 'barrel', label: 'TNT Barrel', short: 'Barrel', color: '#dc2626', w: 36, h: 44, tab: 'terrain' },
  { id: 'prop_sandbag', label: 'Sandbag Cover', short: 'Sandbag', color: '#a89060', w: 72, h: 36, tab: 'terrain' },
  { id: 'prop_car', label: 'Wrecked Car', short: 'Car', color: '#64748b', w: 118, h: 50, tab: 'terrain' },
  { id: 'prop_bunker', label: 'Concrete Bunker', short: 'Bunker', color: '#475569', w: 124, h: 68, tab: 'terrain' },
  { id: 'key', label: 'Golden Key', short: 'Key', color: '#f59e0b', w: 40, h: 40, unique: true, tab: 'terrain' },
  { id: 'gate', label: 'Locked Gate', short: 'Gate', color: '#475569', w: 36, h: 168, unique: true, tab: 'terrain' },
  { id: 'spawn', label: 'Start Spawn', short: 'Spawn', color: '#22c55e', w: 40, h: 48, unique: true, tab: 'terrain' },
  { id: 'exit', label: 'Goal Flag', short: 'Exit', color: '#ffd54f', w: 44, h: 160, unique: true, tab: 'terrain' },

  // Weapons & Loot
  { id: 'crate_weapon', label: 'Weapon Crate', short: '? Gun', color: '#f59e0b', w: 42, h: 42, tab: 'loot' },
  { id: 'crate_coin', label: 'Coin Crate', short: '? Coin', color: '#eab308', w: 42, h: 42, tab: 'loot' },
  { id: 'coin', label: 'Credit', short: 'Credit', color: '#facc15', w: 40, h: 40, tab: 'loot' },
  { id: 'checkpoint', label: 'Checkpoint', short: 'Checkpt', color: '#38bdf8', w: 40, h: 52, tab: 'loot' },
  { id: 'power_heart', label: 'Medkit', short: 'Heart', color: '#fb7185', w: 40, h: 40, tab: 'loot' },
  { id: 'power_shield', label: 'Energy Shield', short: 'Shield', color: '#06b6d4', w: 40, h: 40, tab: 'loot' },
  { id: 'w_shotgun', label: 'Scrap Shotgun', short: 'Shotgun', color: '#fb923c', w: 44, h: 40, tab: 'loot' },
  { id: 'w_smg', label: 'Pulse SMG', short: 'SMG', color: '#2dd4bf', w: 44, h: 40, tab: 'loot' },
  { id: 'w_rail', label: 'Rail Rifle', short: 'Rail', color: '#a855f7', w: 44, h: 40, tab: 'loot' },
  { id: 'w_grenade', label: 'Thumper GL', short: 'Launcher', color: '#f87171', w: 44, h: 40, tab: 'loot' },
  { id: 'w_flamer', label: 'Solar Flamer', short: 'Flamer', color: '#f97316', w: 44, h: 40, tab: 'loot' },
  { id: 'w_spread', label: 'Spread Gun', short: 'Spread', color: '#ef4444', w: 44, h: 40, tab: 'loot' },
  { id: 'capsule_spread', label: 'Spread Pod', short: 'S-Pod', color: '#dc2626', w: 48, h: 40, tab: 'loot' },
  { id: 'capsule_drone', label: 'Drone Pod', short: 'D-Pod', color: '#06b6d4', w: 48, h: 40, tab: 'loot' },

  // Z-Enemies
  { id: 'e_shambler', label: 'Shambler Z', short: 'Shambler', color: '#65a30d', w: 36, h: 40, tab: 'enemies' },
  { id: 'e_sprinter', label: 'Sprinter Z', short: 'Sprinter', color: '#16a34a', w: 36, h: 40, tab: 'enemies' },
  { id: 'e_spitter', label: 'Acid Spitter', short: 'Spitter', color: '#84cc16', w: 36, h: 40, tab: 'enemies' },
  { id: 'e_flyer', label: 'Buzz Flyer', short: 'Flyer', color: '#7c3aed', w: 38, h: 36, tab: 'enemies' },
  { id: 'e_brute', label: 'Shield Brute', short: 'Brute', color: '#b91c1c', w: 46, h: 48, tab: 'enemies' },
  { id: 'e_shield', label: 'Riot Trooper', short: 'Riot', color: '#0284c7', w: 46, h: 50, tab: 'enemies' },
  { id: 'e_sniper', label: 'Laser Sniper', short: 'Sniper', color: '#365314', w: 36, h: 40, tab: 'enemies' },
  { id: 'e_walker', label: 'Mortar Walker', short: 'Walker', color: '#ea580c', w: 54, h: 62, tab: 'enemies' },
  { id: 'e_spiker', label: 'Spiker Z', short: 'Spiker', color: '#4d7c0f', w: 38, h: 40, tab: 'enemies' },
  { id: 'e_jumper', label: 'Leaper Z', short: 'Jumper', color: '#0d9488', w: 38, h: 40, tab: 'enemies' },
];

const TOOL_MAP: Record<PlaceableKind, ToolDef> = TOOLS.reduce((acc, t) => {
  acc[t.id] = t;
  return acc;
}, {} as Record<PlaceableKind, ToolDef>);

const VALID_KINDS = new Set<string>(TOOLS.map((t) => t.id));

function getItemBounds(item: CustomPlaceable): { x: number; y: number; w: number; h: number } {
  const def = TOOL_MAP[item.kind];
  if (
    item.kind === 'ground' ||
    item.kind === 'platform' ||
    item.kind === 'crumble' ||
    item.kind === 'moving' ||
    item.kind === 'moving_y' ||
    item.kind === 'bridge' ||
    item.kind === 'conveyor'
  ) {
    return { x: item.x, y: item.y, w: item.w ?? def.w, h: item.h ?? def.h };
  }
  if (item.kind === 'gate') {
    return { x: item.x, y: item.y - 128, w: 36, h: 168 };
  }
  if (item.kind === 'exit') {
    return { x: item.x + 8, y: item.y - 120, w: 36, h: 160 };
  }
  if (item.kind === 'barrel') {
    return { x: item.x, y: item.y - 8, w: 34, h: 48 };
  }
  if (item.kind === 'checkpoint') {
    return { x: item.x + 4, y: item.y - 12, w: 32, h: 52 };
  }
  if (item.kind === 'prop_sandbag') {
    return { x: item.x, y: item.y + 4, w: 72, h: 36 };
  }
  if (item.kind === 'prop_car') {
    return { x: item.x, y: item.y - 10, w: 118, h: 50 };
  }
  if (item.kind === 'prop_bunker') {
    return { x: item.x, y: item.y - 28, w: 124, h: 68 };
  }
  return { x: item.x, y: item.y, w: def.w, h: def.h };
}

function drawItemPreview(
  ctx: CanvasRenderingContext2D,
  item: CustomPlaceable,
  biome: BiomeId,
  alpha = 1
) {
  const pal = BIOMES[biome];
  const { x, y } = item;
  ctx.save();
  ctx.globalAlpha = alpha;

  switch (item.kind) {
    case 'ground': {
      const w = item.w ?? 200;
      const h = item.h ?? 120;
      ctx.fillStyle = pal.dirt;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = pal.dirtDark;
      ctx.fillRect(x, y + 26, w, h - 26);
      ctx.fillStyle = pal.top;
      ctx.fillRect(x, y, w, 16);
      ctx.fillStyle = pal.topHighlight;
      ctx.fillRect(x, y, w, 5);
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      break;
    }
    case 'platform': {
      const w = item.w ?? 160;
      const h = item.h ?? 28;
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 5);
      ctx.fill();
      ctx.fillStyle = pal.top;
      ctx.fillRect(x + 2, y + 2, w - 4, 7);
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      break;
    }
    case 'crumble': {
      const w = item.w ?? 120;
      ctx.fillStyle = '#d97706';
      ctx.fillRect(x, y, w, 22);
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x, y, w, 22);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x + w * 0.35, y);
      ctx.lineTo(x + w * 0.44, y + 12);
      ctx.lineTo(x + w * 0.38, y + 22);
      ctx.stroke();
      break;
    }
    case 'moving':
    case 'moving_y': {
      const isY = item.kind === 'moving_y';
      const w = item.w ?? (isY ? 120 : 136);
      ctx.fillStyle = isY ? '#0284c7' : '#0ea5e9';
      ctx.beginPath();
      ctx.roundRect(x, y, w, 22, 6);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isY ? '↕ LIFT Y' : '⇄ MOVING', x + w / 2, y + 15);
      break;
    }
    case 'bridge': {
      const w = item.w ?? 160;
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, y, w, 24);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + 2, y + 2, w - 4, 6);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, 24);
      ctx.fillStyle = '#f97316';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BLAST', x + w / 2, y + 19);
      break;
    }
    case 'conveyor': {
      const w = item.w ?? 200;
      ctx.fillStyle = '#475569';
      ctx.fillRect(x, y, w, 26);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x + 2, y + 2, w - 4, 9);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, 26);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('››› BELT ›››', x + w / 2, y + 21);
      break;
    }
    case 'turret': {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.fillRect(x + 4, y + 28, 40, 12);
      ctx.strokeRect(x + 4, y + 28, 40, 12);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(x + 24, y + 24, 14, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(x + 2, y + 17, 22, 7);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(x + 21, y + 21, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'spring': {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x + 6, y + 26, 36, 14);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 12, 40, 14, 4);
      ctx.fill();
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, y + 12, 40, 14);
      break;
    }
    case 'spike': {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 17, y + 40);
        ctx.lineTo(x + i * 17 + 8.5, y + 18);
        ctx.lineTo(x + i * 17 + 17, y + 40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'barrel': {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(x + 2, y - 6, 32, 46, 5);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x + 2, y + 9, 32, 14);
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y - 6, 32, 46);
      ctx.fillStyle = '#162b45';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TNT', x + 18, y + 19);
      break;
    }
    case 'prop_sandbag': {
      ctx.fillStyle = '#a89060';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          ctx.beginPath();
          ctx.roundRect(x + c * 23 + (r % 2) * 4, y + 40 - (r + 1) * 11, 24, 12, 5);
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    }
    case 'prop_car': {
      const base = y + 40;
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 4, base - 30, 110, 22, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.roundRect(x + 24, base - 48, 62, 20, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(x + 26, base - 8, 10, 0, Math.PI * 2);
      ctx.arc(x + 92, base - 8, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'prop_bunker': {
      const base = y + 40;
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.fillRect(x + 4, base - 68, 116, 68);
      ctx.strokeRect(x + 4, base - 68, 116, 68);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, base - 68, 124, 12);
      ctx.strokeRect(x, base - 68, 124, 12);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 24, base - 44, 76, 12);
      break;
    }
    case 'crate_weapon':
    case 'crate_coin': {
      ctx.fillStyle = item.kind === 'crate_weapon' ? '#f59e0b' : '#facc15';
      ctx.beginPath();
      ctx.roundRect(x, y, 42, 42, 6);
      ctx.fill();
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#162b45';
      ctx.font = '900 22px "Archivo Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.kind === 'crate_weapon' ? '!' : '?', x + 21, y + 29);
      break;
    }
    case 'coin': {
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.arc(x + 20, y + 20, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(x + 17, y + 13, 6, 14);
      break;
    }
    case 'checkpoint': {
      ctx.fillStyle = '#475569';
      ctx.fillRect(x + 14, y - 12, 6, 52);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(x + 20, y - 10);
      ctx.lineTo(x + 42, y - 1);
      ctx.lineTo(x + 20, y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case 'key': {
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x + 14, y + 20, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(x + 22, y + 17, 16, 6);
      ctx.strokeRect(x + 22, y + 17, 16, 6);
      ctx.fillRect(x + 32, y + 23, 5, 7);
      break;
    }
    case 'gate': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, y - 128, 36, 168);
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y - 128, 36, 168);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(x + 18, y - 48, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'spawn': {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.roundRect(x + 6, y, 28, 40, 8);
      ctx.fill();
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('START', x + 20, y - 6);
      break;
    }
    case 'exit': {
      ctx.fillStyle = '#162b45';
      ctx.fillRect(x + 17, y - 120, 6, 160);
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.arc(x + 20, y - 122, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(x + 23, y - 110);
      ctx.lineTo(x + 58, y - 94);
      ctx.lineTo(x + 23, y - 78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'power_heart': {
      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + 20, y + 20, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 17, y + 12, 6, 16);
      ctx.fillRect(x + 12, y + 17, 16, 6);
      break;
    }
    case 'power_shield': {
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#162b45';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 6);
      ctx.lineTo(x + 34, y + 12);
      ctx.lineTo(x + 30, y + 28);
      ctx.lineTo(x + 20, y + 36);
      ctx.lineTo(x + 10, y + 28);
      ctx.lineTo(x + 6, y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'w_shotgun':
    case 'w_smg':
    case 'w_rail':
    case 'w_grenade':
    case 'w_flamer':
    case 'w_spread': {
      const wId = item.kind.slice(2) as WeaponId;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + 20, y + 20, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(x + 16, y + 20);
      drawWeaponSprite(ctx, wId, 0, 0.82);
      ctx.restore();
      break;
    }
    case 'capsule_spread':
    case 'capsule_drone': {
      const isDrone = item.kind === 'capsule_drone';
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 20);
      ctx.lineTo(x + 2, y + 8);
      ctx.lineTo(x + 16, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isDrone ? '#06b6d4' : '#ef4444';
      ctx.beginPath();
      ctx.roundRect(x + 14, y + 8, 28, 24, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 14px "Archivo Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isDrone ? 'D' : 'S', x + 28, y + 25);
      break;
    }
    default: {
      // Tactical Z-Enemy silhouettes matching in-game combat style
      const def = TOOL_MAP[item.kind];
      const isBrute = item.kind === 'e_brute';
      const isFlyer = item.kind === 'e_flyer';
      const isSpitter = item.kind === 'e_spitter';
      const isSpiker = item.kind === 'e_spiker';
      const cx = x + 20;
      const by = y + 40;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;

      if (isFlyer) {
        ctx.fillStyle = '#312e81';
        ctx.beginPath();
        ctx.moveTo(cx, y + 18);
        ctx.lineTo(cx - 20, y + 6);
        ctx.lineTo(cx - 14, y + 24);
        ctx.lineTo(cx + 14, y + 24);
        ctx.lineTo(cx + 20, y + 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(cx, y + 18, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff3b30';
        ctx.beginPath();
        ctx.arc(cx + 4, y + 16, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const tw = isBrute ? 28 : 18;
        const th = isBrute ? 22 : 17;
        const torsoY = by - 11 - th;
        // Legs
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(cx - tw * 0.4, by - 12, 6, 12);
        ctx.fillRect(cx + tw * 0.1, by - 12, 6, 12);
        // Spiker dorsal spikes
        if (isSpiker) {
          ctx.fillStyle = '#e2e8f0';
          for (const dx of [-6, 0, 6]) {
            ctx.beginPath();
            ctx.moveTo(cx + dx - 3, torsoY);
            ctx.lineTo(cx + dx, torsoY - 11);
            ctx.lineTo(cx + dx + 3, torsoY);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
        // Torso
        ctx.fillStyle = isBrute ? '#334155' : isSpitter ? '#ca8a04' : def.color;
        ctx.beginPath();
        ctx.roundRect(cx - tw / 2, torsoY, tw, th, 4);
        ctx.fill();
        ctx.stroke();
        // Spitter acid sac
        if (isSpitter) {
          ctx.fillStyle = '#a3e635';
          ctx.beginPath();
          ctx.arc(cx + 4, torsoY + 9, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Brute shield
        if (isBrute) {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(cx + tw / 2 - 2, torsoY - 2, 7, 26);
          ctx.strokeRect(cx + tw / 2 - 2, torsoY - 2, 7, 26);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(cx + tw / 2 - 1, torsoY + 13, 5, 5);
        }
        // Head
        ctx.fillStyle = isBrute ? '#1e293b' : isSpitter ? '#334155' : '#6b7e5c';
        ctx.beginPath();
        ctx.arc(cx + 1, torsoY - 6, isBrute ? 8.5 : 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Glowing undead eye
        ctx.fillStyle = isSpitter ? '#bef264' : isBrute ? '#ef4444' : '#fef08a';
        ctx.fillRect(cx + 2, torsoY - 8, 4, 3);
      }
      // Label
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText(def.short, cx, y - 6);
      ctx.fillText(def.short, cx, y - 6);
      break;
    }
  }
  ctx.restore();
}

export function LevelBuilder({
  initialLevel,
  savedLevels,
  onChangeDraft,
  onSaveLevel,
  onDeleteLevel,
  onPlaytest,
  onExit,
}: LevelBuilderProps) {
  const [draft, setDraft] = useState<CustomLevelJSON>(initialLevel);
  const [tool, setTool] = useState<ToolId>('ground');
  const [tab, setTab] = useState<PaletteTab>('terrain');
  const [camX, setCamX] = useState(0);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showLoadDrawer, setShowLoadDrawer] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmPlaytest, setConfirmPlaytest] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const paintingRef = useRef<'add' | 'erase' | 'pan' | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panAnchorRef = useRef<{ clientX: number; camX: number } | null>(null);
  const lastCellRef = useRef<string>('');
  const statusTimerRef = useRef<number | null>(null);

  const [viewportW, setViewportW] = useState(1100);
  const [viewportH, setViewportH] = useState(520);

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 2200);
  }, []);

  useEffect(() => {
    onChangeDraft(draft);
  }, [draft, onChangeDraft]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  // Measure canvas wrapper
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setViewportW(Math.max(320, Math.floor(rect.width)));
      setViewportH(Math.max(260, Math.floor(rect.height)));
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = viewportH / WORLD_HEIGHT;
  const visibleWorldW = viewportW / Math.max(0.25, scale);
  const maxCamX = Math.max(0, draft.width - visibleWorldW);
  const clampedCamX = Math.min(camX, maxCamX);

  const screenToGrid = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const wx = sx / scale + clampedCamX;
      const wy = sy / scale;
      const gx = Math.max(0, Math.min(draft.width - GRID, Math.floor(wx / GRID) * GRID));
      const gy = Math.max(40, Math.min(WORLD_HEIGHT - GRID, Math.floor(wy / GRID) * GRID));
      return { x: gx, y: gy, wx, wy };
    },
    [clampedCamX, draft.width, scale]
  );

  const applyToolAt = useCallback(
    (gx: number, gy: number, wx: number, wy: number, mode: 'add' | 'erase') => {
      setDraft((prev) => {
        if (mode === 'erase') {
          const idx = [...prev.items].reverse().findIndex((it) => {
            const b = getItemBounds(it);
            return wx >= b.x - 6 && wx <= b.x + b.w + 6 && wy >= b.y - 6 && wy <= b.y + b.h + 6;
          });
          if (idx === -1) return prev;
          const realIdx = prev.items.length - 1 - idx;
          const nextItems = prev.items.filter((_, i) => i !== realIdx);
          return { ...prev, items: nextItems, updatedAt: Date.now() };
        }

        if (tool === 'erase' || tool === 'pan') return prev;
        const def = TOOL_MAP[tool];
        let nextItems = [...prev.items];

        if (def.unique) {
          nextItems = nextItems.filter((it) => it.kind !== tool);
        } else {
          // Avoid stacking the exact same item on the exact same cell
          nextItems = nextItems.filter(
            (it) => !(it.kind === tool && Math.abs(it.x - gx) < 20 && Math.abs(it.y - gy) < 20)
          );
        }

        const newItem: CustomPlaceable = {
          kind: tool,
          x: gx,
          y: gy,
          ...(tool === 'ground' ||
          tool === 'platform' ||
          tool === 'crumble' ||
          tool === 'moving' ||
          tool === 'moving_y' ||
          tool === 'bridge' ||
          tool === 'conveyor'
            ? { w: def.w, h: def.h }
            : {}),
        };
        nextItems.push(newItem);
        return { ...prev, items: nextItems, updatedAt: Date.now() };
      });
    },
    [tool]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Two-finger gesture or explicit Pan mode pans the map smoothly
    if (activePointersRef.current.size >= 2 || tool === 'pan' || e.button === 1) {
      paintingRef.current = 'pan';
      panAnchorRef.current = { clientX: e.clientX, camX: clampedCamX };
      return;
    }
    const pt = screenToGrid(e.clientX, e.clientY);
    if (!pt) return;
    const isErase = e.button === 2 || tool === 'erase';
    paintingRef.current = isErase ? 'erase' : 'add';
    const key = `${pt.x},${pt.y},${paintingRef.current}`;
    lastCellRef.current = key;
    applyToolAt(pt.x, pt.y, pt.wx, pt.wy, paintingRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (paintingRef.current === 'pan' && panAnchorRef.current) {
      const dx = (e.clientX - panAnchorRef.current.clientX) / Math.max(0.25, scale);
      setCamX(Math.max(0, Math.min(maxCamX, panAnchorRef.current.camX - dx)));
      return;
    }
    const pt = screenToGrid(e.clientX, e.clientY);
    if (!pt) return;
    setHoverCell({ x: pt.x, y: pt.y });
    if (!paintingRef.current || paintingRef.current === 'pan') return;
    const key = `${pt.x},${pt.y},${paintingRef.current}`;
    if (key === lastCellRef.current) return;
    lastCellRef.current = key;
    applyToolAt(pt.x, pt.y, pt.wx, pt.wy, paintingRef.current);
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e) activePointersRef.current.delete(e.pointerId);
    else activePointersRef.current.clear();
    paintingRef.current = null;
    panAnchorRef.current = null;
    lastCellRef.current = '';
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    setCamX((c) => Math.max(0, Math.min(maxCamX, c + delta * 1.1)));
  };

  // Render editor canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(viewportW * dpr);
    canvas.height = Math.floor(viewportH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = BIOMES[draft.biome];
    // Sky backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, viewportH);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(0.65, pal.skyMid);
    sky.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Subtle parallax hills
    ctx.save();
    ctx.scale(scale, scale);

    ctx.fillStyle = pal.hillFar;
    ctx.globalAlpha = 0.45;
    for (let i = -1; i < 6; i++) {
      const hx = i * 440 - (clampedCamX * 0.22) % 440;
      ctx.beginPath();
      ctx.arc(hx + 220, 680, 260, Math.PI, 0);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.translate(-clampedCamX, 0);

    // 40px editor grid
    ctx.strokeStyle = 'rgba(22, 43, 69, 0.14)';
    ctx.lineWidth = 1;
    const startX = Math.floor(clampedCamX / GRID) * GRID;
    const endX = Math.min(draft.width, clampedCamX + visibleWorldW + GRID);
    for (let gx = startX; gx <= endX; gx += GRID) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, WORLD_HEIGHT);
      ctx.stroke();
    }
    for (let gy = 0; gy <= WORLD_HEIGHT; gy += GRID) {
      ctx.beginPath();
      ctx.moveTo(startX, gy);
      ctx.lineTo(endX, gy);
      ctx.stroke();
    }

    // Ground horizon guide line (y=600)
    ctx.strokeStyle = 'rgba(22, 43, 69, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(0, 600);
    ctx.lineTo(draft.width, 600);
    ctx.stroke();
    ctx.setLineDash([]);

    // World border at right edge
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(draft.width, 0);
    ctx.lineTo(draft.width, WORLD_HEIGHT);
    ctx.stroke();

    // Draw terrain first, then objects, then enemies
    const layerOrder = (kind: PlaceableKind) => {
      if (
        kind === 'ground' ||
        kind === 'platform' ||
        kind === 'crumble' ||
        kind === 'moving' ||
        kind === 'moving_y' ||
        kind === 'bridge' ||
        kind === 'conveyor'
      )
        return 0;
      if (kind.startsWith('e_') || kind === 'turret') return 2;
      return 1;
    };
    const sorted = [...draft.items].sort((a, b) => layerOrder(a.kind) - layerOrder(b.kind));
    for (const item of sorted) {
      drawItemPreview(ctx, item, draft.biome, 1);
    }

    // Ghost cursor preview
    if (hoverCell && tool !== 'pan') {
      if (tool === 'erase') {
        ctx.strokeStyle = '#ef4444';
        ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
        ctx.lineWidth = 3;
        ctx.fillRect(hoverCell.x, hoverCell.y, GRID, GRID);
        ctx.strokeRect(hoverCell.x, hoverCell.y, GRID, GRID);
      } else {
        const def = TOOL_MAP[tool];
        const preview: CustomPlaceable = {
          kind: tool,
          x: hoverCell.x,
          y: hoverCell.y,
          ...(tool === 'ground' ||
          tool === 'platform' ||
          tool === 'crumble' ||
          tool === 'moving' ||
          tool === 'moving_y' ||
          tool === 'bridge' ||
          tool === 'conveyor'
            ? { w: def.w, h: def.h }
            : {}),
        };
        drawItemPreview(ctx, preview, draft.biome, 0.58);
      }
    }

    ctx.restore();
  }, [clampedCamX, draft, hoverCell, scale, tool, viewportH, viewportW, visibleWorldW]);

  const handleSave = () => {
    const id = draft.id || `custom-${Date.now()}`;
    const toSave: CustomLevelJSON = {
      ...draft,
      id,
      name: draft.name.trim() || 'Untitled Stage',
      updatedAt: Date.now(),
    };
    setDraft(toSave);
    onSaveLevel(toSave);
    flashStatus('Stage saved!');
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (draft.name || 'rionation-stage').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashStatus('Exported JSON');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<CustomLevelJSON>;
        if (!parsed || !Array.isArray(parsed.items)) {
          flashStatus('Invalid level file');
          return;
        }
        const biome: BiomeId =
          parsed.biome && BIOME_ORDER.includes(parsed.biome) ? parsed.biome : 'frontier';
        const items: CustomPlaceable[] = parsed.items
          .filter((it): it is CustomPlaceable =>
            Boolean(
              it &&
                typeof it.x === 'number' &&
                typeof it.y === 'number' &&
                VALID_KINDS.has(String(it.kind))
            )
          )
          .map((it) => ({
            kind: it.kind,
            x: Math.round(it.x),
            y: Math.round(it.y),
            ...(typeof it.w === 'number' ? { w: it.w } : {}),
            ...(typeof it.h === 'number' ? { h: it.h } : {}),
          }));
        const imported: CustomLevelJSON = {
          id: `custom-${Date.now()}`,
          name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Imported Stage',
          biome,
          width: Math.max(1600, Math.min(4800, Number(parsed.width) || 2400)),
          items,
          updatedAt: Date.now(),
        };
        setDraft(imported);
        setCamX(0);
        flashStatus(`Imported "${imported.name}"`);
      } catch {
        flashStatus('Could not read JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoad = (lvl: CustomLevelJSON) => {
    setDraft(lvl);
    setCamX(0);
    setShowLoadDrawer(false);
    setConfirmDeleteId(null);
    flashStatus(`Loaded "${lvl.name}"`);
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    const fresh = createStarterCustomLevel();
    setDraft({ ...fresh, id: `custom-${Date.now()}` });
    setCamX(0);
    setConfirmReset(false);
    flashStatus('Reset to starter');
  };

  const tabTools = TOOLS.filter((t) => t.tab === tab);

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#162b45] text-[#162b45] select-none">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#fffdf8] border-b-[3px] border-[#162b45]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            className="game-btn-secondary px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1"
            title="Back to Title"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Menu</span>
          </button>

          <input
            type="text"
            value={draft.name}
            maxLength={32}
            onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
            aria-label="Custom stage name"
            className="w-40 sm:w-52 px-2.5 py-1.5 rounded-lg border-2 border-[#162b45] bg-white text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-amber-400"
            placeholder="Stage name..."
          />

          <select
            value={draft.biome}
            onChange={(e) => setDraft((p) => ({ ...p, biome: e.target.value as BiomeId }))}
            aria-label="Biome"
            className="px-2 py-1.5 rounded-lg border-2 border-[#162b45] bg-white text-xs font-extrabold"
          >
            {BIOME_ORDER.map((b) => (
              <option key={b} value={b}>
                {BIOMES[b].name}
              </option>
            ))}
          </select>

          <select
            value={draft.width}
            onChange={(e) => setDraft((p) => ({ ...p, width: Number(e.target.value) }))}
            aria-label="Stage length"
            className="px-2 py-1.5 rounded-lg border-2 border-[#162b45] bg-white text-xs font-extrabold font-mono-num"
          >
            <option value={2400}>2400px</option>
            <option value={3200}>3200px</option>
            <option value={4000}>4000px</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          {statusMsg && (
            <span className="px-2.5 py-1 rounded-md bg-emerald-100 border-2 border-emerald-600 text-emerald-800 text-[11px] font-extrabold">
              {statusMsg}
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="game-btn-secondary px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Save</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLoadDrawer((s) => !s)}
            className="game-btn-secondary px-2.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Load ({savedLevels.length})</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="game-btn-secondary p-1.5 rounded-lg"
            title="Export JSON"
            aria-label="Export JSON"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="game-btn-secondary p-1.5 rounded-lg"
            title="Import JSON"
            aria-label="Import JSON"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImport}
          />
          <button
            type="button"
            onClick={handleReset}
            className={`px-2 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 border-2 border-[#162b45] ${
              confirmReset ? 'bg-rose-500 text-white' : 'bg-white text-[#162b45] hover:bg-rose-50'
            }`}
            title="Reset to starter layout"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {confirmReset ? 'Sure?' : ''}
          </button>
          <button
            type="button"
            onClick={() => {
              const hasSpawn = draft.items.some((i) => i.kind === 'spawn');
              const hasExit = draft.items.some((i) => i.kind === 'exit');
              if ((!hasSpawn || !hasExit) && !confirmPlaytest) {
                setConfirmPlaytest(true);
                window.setTimeout(() => setConfirmPlaytest(false), 3000);
                flashStatus(
                  !hasSpawn && !hasExit
                    ? 'Missing Start & Exit! Tap again to test'
                    : !hasSpawn
                    ? 'Missing Start Spawn! Tap again to test'
                    : 'Missing Goal Flag! Tap again to test'
                );
                return;
              }
              setConfirmPlaytest(false);
              onPlaytest(draft);
            }}
            className="game-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-display flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> {confirmPlaytest ? 'Test Anyway' : 'Playtest'}
          </button>
        </div>
      </div>

      {/* Saved Stages Drawer */}
      {showLoadDrawer && (
        <div className="bg-amber-50 border-b-[3px] border-[#162b45] px-4 py-2.5 flex flex-wrap items-center gap-2">
          {savedLevels.length === 0 ? (
            <span className="text-xs font-bold text-slate-600">
              No saved custom levels yet. Click Save to store your stage locally.
            </span>
          ) : (
            savedLevels.map((lvl) => (
              <div
                key={lvl.id}
                className="flex items-center gap-1 bg-white border-2 border-[#162b45] rounded-lg px-2 py-1"
              >
                <button
                  type="button"
                  onClick={() => handleLoad(lvl)}
                  className="text-xs font-extrabold text-[#162b45] hover:text-sky-700"
                >
                  {lvl.name} <span className="text-slate-400 font-normal">({lvl.items.length})</span>
                </button>
                {confirmDeleteId === lvl.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteLevel(lvl.id);
                      setConfirmDeleteId(null);
                      flashStatus('Deleted stage');
                    }}
                    className="ml-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold"
                  >
                    Del?
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(lvl.id)}
                    aria-label={`Delete ${lvl.name}`}
                    className="ml-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Main Editor Canvas */}
      <div ref={containerRef} className="relative flex-1 min-h-0 overflow-hidden bg-sky-200">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={(e) => {
            handlePointerUp(e);
            setHoverCell(null);
          }}
          onContextMenu={(e) => e.preventDefault()}
          onWheel={handleWheel}
          className={`block w-full h-full touch-none ${tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
        />

        {/* Quick pan controls */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-1.5 bg-[#fffdf8]/95 border-2 border-[#162b45] rounded-xl px-2 py-1 shadow-md">
            <button
              type="button"
              onClick={() => setCamX((c) => Math.max(0, c - 320))}
              aria-label="Pan left"
              className="p-1 rounded hover:bg-slate-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.round(maxCamX))}
              value={Math.round(clampedCamX)}
              onChange={(e) => setCamX(Number(e.target.value))}
              aria-label="Horizontal scroll"
              className="w-40 sm:w-64 accent-[#e53935]"
            />
            <button
              type="button"
              onClick={() => setCamX((c) => Math.min(maxCamX, c + 320))}
              aria-label="Pan right"
              className="p-1 rounded hover:bg-slate-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-[10px] font-mono-num font-bold text-slate-600 pr-1">
              {draft.items.length} items
            </span>
          </div>
          <div className="hidden md:block ml-auto px-2.5 py-1 rounded-lg bg-[#162b45]/85 text-white text-[11px] font-bold">
            Left-click / Drag: Place · Right-click: Erase · Scroll: Pan
          </div>
        </div>
      </div>

      {/* Bottom Palette */}
      <div className="bg-[#fffdf8] border-t-[3px] border-[#162b45] px-3 py-2 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(
              [
                ['terrain', 'Terrain & Traps'],
                ['loot', 'Weapons & Loot'],
                ['enemies', 'Z-Enemies'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold border-2 transition-colors ${
                  tab === id
                    ? 'bg-[#162b45] text-[#ffd54f] border-[#162b45]'
                    : 'bg-white text-[#162b45] border-[#162b45]/30 hover:border-[#162b45]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTool((t) => (t === 'pan' ? 'ground' : 'pan'))}
              className={`px-3 py-1 rounded-lg text-xs font-extrabold border-2 flex items-center gap-1.5 ${
                tool === 'pan'
                  ? 'bg-sky-600 text-white border-[#162b45]'
                  : 'bg-white text-sky-700 border-sky-300 hover:border-sky-600'
              }`}
            >
              <Hand className="w-3.5 h-3.5" /> Pan
            </button>
            <button
              type="button"
              onClick={() => setTool('erase')}
              className={`px-3 py-1 rounded-lg text-xs font-extrabold border-2 flex items-center gap-1.5 ${
                tool === 'erase'
                  ? 'bg-rose-600 text-white border-[#162b45]'
                  : 'bg-white text-rose-600 border-rose-300 hover:border-rose-600'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" /> Erase
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {tabTools.map((t) => {
            const active = tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                title={t.label}
                className={`shrink-0 px-2.5 py-1.5 rounded-xl border-2 text-xs font-extrabold flex items-center gap-1.5 transition-transform ${
                  active
                    ? 'bg-[#fff3b0] border-[#162b45] -translate-y-0.5 shadow-[0_3px_0_#162b45]'
                    : 'bg-white border-[#162b45]/30 hover:border-[#162b45]'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm border border-[#162b45] inline-block"
                  style={{ backgroundColor: t.color }}
                />
                {t.short}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
