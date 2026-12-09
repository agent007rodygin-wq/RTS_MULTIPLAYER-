import React, { useState, useEffect, useCallback } from 'react';

export interface FTUEStep {
  id: string;
  stepNumber: number;
  totalSteps: number;
  title: string;
  description: string;
  targetSelector: string; // CSS selector of the real element on the game HUD
  fallbackPosition: {
    top?: string;
    left?: string;
    bottom?: string;
    right?: string;
  };
  tooltipPlacement: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'center';
  realAssetIcon?: string;
  actionText: string;
  rewardText: string;
  rewardAmount?: number;
}

export const FTUE_STEPS: FTUEStep[] = [
  {
    id: 'step_cabinet',
    stepNumber: 1,
    totalSteps: 4,
    title: 'Личный кабинет наместника',
    description: 'В левом верхнем углу находится круглая кнопка герба. Нажмите на неё, чтобы открыть свой профиль, проверить ранг, текущий опыт и параметры города.',
    targetSelector: '.player-info button:first-child',
    fallbackPosition: { top: '16px', left: '16px' },
    tooltipPlacement: 'bottom-right',
    realAssetIcon: '/Gui/Front/значек личного кабинета вход в личный кабинет/Image-3.webp',
    actionText: 'Нажмите на герб профиля',
    rewardText: '+50 монет за знакомство',
    rewardAmount: 50,
  },
  {
    id: 'step_achievements',
    stepNumber: 2,
    totalSteps: 4,
    title: 'Вкладка «Достижения»',
    description: 'Открыта вкладка «Достижения». Здесь фиксируются ваши долгосрочные заслуги и выдаются ценные награды за развитие поселения.',
    targetSelector: '.profile-tabs-row button[data-tab="achievements"]',
    fallbackPosition: { top: '140px', left: '320px' },
    tooltipPlacement: 'bottom-left',
    actionText: 'Ознакомьтесь со списком ачивок',
    rewardText: '+50 монет и свиток опыта',
    rewardAmount: 50,
  },
  {
    id: 'step_main_menu',
    stepNumber: 3,
    totalSteps: 4,
    title: 'Главное меню (Планшет)',
    description: 'В правом нижнем углу расположен планшет управления городом. Через него открываются строительство, инвентарь, мировая карта и рынок.',
    targetSelector: 'img[src*="tablet_button.webp"]',
    fallbackPosition: { bottom: '24px', right: '24px' },
    tooltipPlacement: 'top-left',
    realAssetIcon: '/Gui/Front/планшет (основное меню)/tablet_button.webp',
    actionText: 'Откройте планшет управления',
    rewardText: '+50 монет',
    rewardAmount: 50,
  },
  {
    id: 'step_sawmill',
    stepNumber: 4,
    totalSteps: 4,
    title: 'Строительство первой Лесопилки',
    description: 'В меню построек перейдите в категорию «Производство» и выберите Лесопилку. Разместите её на свободной клетке равнины для автоматической заготовки досок.',
    targetSelector: 'img[src*="town-Bottom1.webp"], .build-menu-btn',
    fallbackPosition: { bottom: '24px', right: '180px' },
    tooltipPlacement: 'top-left',
    realAssetIcon: '/Gui/GUI_Menu/основеное меню/город/town-Bottom1.webp',
    actionText: 'Постройте лесопилку на равнине',
    rewardText: '+200 золотых монет',
    rewardAmount: 200,
  },
];

interface FTUETourOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenProfile?: () => void;
  onCloseProfile?: () => void;
  onRewardClaim?: (stepId: string, amount: number) => void;
}

export const FTUETourOverlay: React.FC<FTUETourOverlayProps> = ({
  isOpen,
  onClose,
  onOpenProfile,
  onCloseProfile,
  onRewardClaim,
}) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  const step = FTUE_STEPS[currentStepIndex];

  // Measure target bounding rect if present in DOM
  const updateTargetRect = useCallback(() => {
    if (!step) return;
    try {
      const el = document.querySelector(step.targetSelector);
      if (el) {
        setTargetRect(el.getBoundingClientRect());
        return;
      }
    } catch {
      // Ignore query errors
    }
    setTargetRect(null);
  }, [step]);

  useEffect(() => {
    if (!isOpen) return;
    // Wait for modal transitions (such as closing the profile) to commit before
    // measuring the next target in the game HUD.
    const frame = window.requestAnimationFrame(updateTargetRect);
    window.addEventListener('resize', updateTargetRect);
    window.addEventListener('scroll', updateTargetRect);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateTargetRect);
      window.removeEventListener('scroll', updateTargetRect);
    };
  }, [isOpen, updateTargetRect]);

  if (!isOpen || !step) return null;

  // Keep the spotlight centered on the visible achievements button.
  const spotlightRect = targetRect && step.id === 'step_achievements'
    ? new DOMRect(targetRect.left + 1, targetRect.top, targetRect.width, targetRect.height)
    : targetRect;

  const handleNext = () => {
    if (step.rewardAmount && onRewardClaim) {
      onRewardClaim(step.id, step.rewardAmount);
    }
    if (step.id === 'step_achievements') {
      onCloseProfile?.();
    }
    if (currentStepIndex + 1 < FTUE_STEPS.length) {
      setCurrentStepIndex(currentStepIndex + 1);
    } else {
      onClose();
    }
  };

  const handleOpenProfileAndContinue = () => {
    onOpenProfile?.();
    handleNext();
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[10000] select-none ${currentStepIndex === 0 ? 'pointer-events-auto' : 'pointer-events-none'}`}
      onClick={currentStepIndex === 0 ? handleOpenProfileAndContinue : undefined}
    >
      {/* Dark backdrop with SVG mask cutout for spotlight */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        <defs>
          <mask id="ftue-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {spotlightRect && (
              <rect
                x={spotlightRect.left - 6}
                y={spotlightRect.top - 6}
                width={spotlightRect.width + 12}
                height={spotlightRect.height + 12}
                rx="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(8, 12, 18, 0.72)"
          mask="url(#ftue-spotlight-mask)"
        />
      </svg>

      {/* Spotlight border ring if element is found */}
      {spotlightRect && (
        <div
          className="absolute pointer-events-none transition-all duration-300"
          style={{
            left: `${spotlightRect.left - 6}px`,
            top: `${spotlightRect.top - 6}px`,
            width: `${spotlightRect.width + 12}px`,
            height: `${spotlightRect.height + 12}px`,
            borderRadius: '12px',
            border: '2px solid rgba(245, 158, 11, 0.9)',
            boxShadow: '0 0 0 4px rgba(245, 158, 11, 0.25)',
          }}
        />
      )}

      {/* Clean Unslop Tour Card (No emojis, no purple glows, authentic typography) */}
      <div
        className="absolute z-10 pointer-events-auto transition-all duration-300"
        style={{
          ...(targetRect
            ? {
                top:
                  step.tooltipPlacement.startsWith('bottom')
                    ? `${Math.min(window.innerHeight - 260, targetRect.bottom + 16)}px`
                    : undefined,
                bottom:
                  step.tooltipPlacement.startsWith('top')
                    ? `${Math.max(16, window.innerHeight - targetRect.top + 16)}px`
                    : undefined,
                left: step.tooltipPlacement.endsWith('right')
                  ? `${Math.max(16, targetRect.left)}px`
                  : undefined,
                right: step.tooltipPlacement.endsWith('left')
                  ? `${Math.max(16, window.innerWidth - targetRect.right)}px`
                  : undefined,
              }
            : step.fallbackPosition),
          maxWidth: '380px',
          width: 'calc(100vw - 32px)',
        }}
        onClick={event => event.stopPropagation()}
      >
        <div className="bg-slate-900/95 border border-slate-700/80 rounded-xl p-5 shadow-2xl backdrop-blur-md text-slate-100 flex flex-col gap-3 font-sans">
          
          {/* Header & Step progress */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2.5">
              {step.realAssetIcon && (
                <img
                  src={step.realAssetIcon}
                  alt=""
                  className="w-7 h-7 object-contain rounded bg-slate-800 p-0.5 border border-slate-700"
                />
              )}
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Обучение градоначальника
              </span>
            </div>
            <span className="text-xs font-mono font-bold bg-slate-800 text-amber-400 px-2.5 py-0.5 rounded border border-slate-700">
              {step.stepNumber} / {step.totalSteps}
            </span>
          </div>

          {/* Title & Copy */}
          <div>
            <h3 className="text-base font-bold text-slate-100 leading-snug mb-1">
              {step.title}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              {step.description}
            </p>
          </div>

          {/* Reward badge */}
          <div className="bg-slate-950/80 rounded-lg px-3 py-2 border border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400 font-medium">Награда за действие:</span>
            <span className="text-amber-400 font-bold font-mono">
              {step.rewardText}
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-1 gap-2">
            <button
              type="button"
              onClick={handlePrev}
              disabled={currentStepIndex === 0}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                currentStepIndex === 0
                  ? 'border-transparent text-slate-600 cursor-not-allowed'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Назад
            </button>

            <button
                type="button"
                onClick={currentStepIndex === 0 ? handleOpenProfileAndContinue : handleNext}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 transition-colors shadow-sm"
            >
                {currentStepIndex + 1 === step.totalSteps
                  ? 'Завершить (+200 🪙)'
                  : 'Понятно, далее'}
            </button>
          </div>

        </div>
      </div>
    </div>
  );
};
