'use client';

import { useState } from 'react';
import {
  CATEGORIES,
  getTemplatesByCategory,
  type HabitCategory,
  type HabitTemplate,
} from '@/lib/habit-templates';
import AppIcon from '@/components/AppIcon';
import { CATEGORY_KEYS } from './constants';
import ChoiceChip from './ChoiceChip';

function TemplateCard({
  template,
  onClick,
}: {
  readonly template: HabitTemplate;
  readonly onClick: () => void;
}): React.ReactElement {
  return (
    <button
      onClick={onClick}
      className="p-3 rounded-lg border border-ink/10 text-left transition-opacity active:opacity-60"
    >
      <div className="mb-1 text-ink"><AppIcon identifier={template.icon} type="habit" className="w-6 h-6" /></div>
      <div className="text-sm font-medium truncate text-ink">
        {template.name}
      </div>
      <div className="text-meta mt-0.5 text-ink/60">
        {template.trackingType === 'binary'
          ? 'Sí/No'
          : `${template.targetValue} ${template.unit}/día`}
      </div>
    </button>
  );
}

function TemplateStep({
  onSelectTemplate,
  onCustom,
}: {
  readonly onSelectTemplate: (template: HabitTemplate) => void;
  readonly onCustom: () => void;
}): React.ReactElement {
  const [selectedCat, setSelectedCat] = useState<HabitCategory>('health');
  const templates = getTemplatesByCategory(selectedCat);

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink/70">
        Elige una plantilla o crea un hábito personalizado
      </p>

      <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 scrollbar-none">
        {CATEGORY_KEYS.map(key => {
          const cat = CATEGORIES[key];
          const isSelected = selectedCat === key;
          return (
            <ChoiceChip key={key} selected={isSelected} onClick={() => setSelectedCat(key)} className="whitespace-nowrap flex-shrink-0">
              <AppIcon identifier={cat.icon} type="category" className="w-3.5 h-3.5" />
              <span>{cat.label}</span>
            </ChoiceChip>
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {templates.map(template => (
          <TemplateCard
            key={template.name}
            template={template}
            onClick={() => onSelectTemplate(template)}
          />
        ))}
      </div>

      <button
        onClick={onCustom}
        className="w-full py-3 rounded-lg text-sm font-medium border border-ink text-ink transition-opacity active:opacity-60"
      >
        Crear personalizado
      </button>
    </div>
  );
}

export default TemplateStep;
