import { memo } from 'react';
import { getSkillNodeSpriteUrl, type Locale, pickLocaleText, type SkillNodeDef } from '@/data';

export interface SkillNodeButtonProps {
  readonly node: SkillNodeDef;
  readonly x: number;
  readonly y: number;
  readonly level: number;
  readonly effectiveCap: number;
  readonly isMaxed: boolean;
  readonly isRefinementTier: boolean;
  readonly prereqOk: boolean;
  readonly canBuy: boolean;
  readonly isSelected: boolean;
  readonly locale: Locale;
  readonly onSelect: (nodeId: string) => void;
  readonly onPurchase: (nodeId: string) => void;
}

export const SkillNodeButton = memo(function SkillNodeButton({
  node,
  x,
  y,
  level,
  effectiveCap,
  isMaxed,
  isRefinementTier,
  prereqOk,
  canBuy,
  isSelected,
  locale,
  onSelect,
  onPurchase,
}: SkillNodeButtonProps) {
  return (
    <button
      type="button"
      data-testid={`skill-node-${node.id}`}
      onClick={() => onSelect(node.id)}
      onDoubleClick={() => {
        if (canBuy) {
          onPurchase(node.id);
        }
      }}
      style={{ left: x, top: y }}
      className={`group absolute flex w-[100px] -translate-x-1/2 -translate-y-1/2 flex-col items-center transition ${
        isSelected ? 'z-20 scale-108' : 'z-10 hover:scale-105'
      }`}
    >
      <div
        className={`relative flex h-11 w-11 items-center justify-center rounded-full border-[3px] shadow-md transition ${
          isMaxed
            ? 'border-[#78350f] bg-gradient-to-b from-[#fde047] to-[#eab308]'
            : canBuy
              ? 'border-[#14532d] bg-gradient-to-b from-[#bbf7d0] to-[#4ade80]'
              : prereqOk
                ? level > 0
                  ? 'border-[#9a3412] bg-gradient-to-b from-[#fef3c7] to-[#e9c88a]'
                  : 'border-[#5c361a] bg-gradient-to-b from-[#f8eed6] to-[#dec494]'
                : 'border-[#57534e] bg-gradient-to-b from-[#b8b0a4] to-[#8c847a] opacity-85'
        } ${
          isSelected
            ? 'ring-[3.5px] ring-[#0ea5e9] ring-offset-2 ring-offset-[#f4e4c1] shadow-[0_0_16px_rgba(14,165,233,0.72)]'
            : ''
        }`}
      >
        <img
          src={getSkillNodeSpriteUrl(node.id)}
          alt=""
          className={`h-6 w-6 object-contain ${!prereqOk ? 'grayscale opacity-75' : ''}`}
        />
        <span
          className={`absolute -top-1 -right-2 rounded-full border border-[#1b1416] px-1 font-mono text-[9px] font-black ${
            isMaxed
              ? 'bg-[#d97706] text-white'
              : canBuy
                ? 'bg-[#15803d] text-white'
                : 'bg-[#3b2314] text-amber-100'
          }`}
        >
          {level}/{effectiveCap}
        </span>
        {isRefinementTier && !isMaxed && (
          <span className="absolute -bottom-1 -left-2 rounded-full border border-[#7c2d12] bg-[#fb923c] px-1 text-[8px] font-black text-white">
            精炼
          </span>
        )}
      </div>
      <span className="mt-0.5 line-clamp-1 rounded border border-[#7c5130]/50 bg-[#fcf4e1]/92 px-1.5 py-0.2 text-[9.5px] font-black text-[#2b1507] shadow-sm">
        {pickLocaleText(locale, node.nameZh.replace('招牌技：', ''), node.name)}
      </span>
    </button>
  );
});
