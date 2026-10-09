'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { Send } from 'lucide-react';

interface DmChatInputProps {
  readonly sending: boolean;
  readonly onSend: (content: string) => Promise<boolean>;
}

const MAX_MESSAGE_LENGTH = 500;
const WARNING_THRESHOLD = 400;
const DANGER_THRESHOLD = 480;
const MAX_TEXTAREA_HEIGHT = 120;

export default function DmChatInput({
  sending,
  onSend,
}: DmChatInputProps): React.ReactElement {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const canSend = value.trim().length > 0 && !sending;

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
  }, [value]);

  const handleSend = useCallback(async (): Promise<void> => {
    if (!canSend) return;
    const content = value.trim();
    setValue('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    const success = await onSend(content);
    if (!success) {
      setValue(content);
    }
  }, [canSend, value, onSend]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  return (
    <div
      className="shrink-0 flex items-end gap-2 p-3 border-t border-ink/10 bg-canvas"
    >
      <div className="flex-1 relative">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Escribe un mensaje..."
          maxLength={MAX_MESSAGE_LENGTH}
          rows={1}
          disabled={sending}
          className={`w-full px-3 py-2 rounded-2xl text-sm resize-none outline-none transition-colors bg-ink/5 text-ink placeholder-ink/40 focus:bg-ink/10 ${sending ? 'opacity-50' : ''}`}
        />
        {value.length > WARNING_THRESHOLD && (
          <span
            className={`absolute right-2 bottom-1 text-[10px] ${
              value.length > DANGER_THRESHOLD
                ? 'text-red-500'
                : 'text-ink/40'
            }`}
          >
            {value.length}/{MAX_MESSAGE_LENGTH}
          </span>
        )}
      </div>
      <button
        onClick={handleSend}
        disabled={!canSend}
        aria-label="Enviar mensaje"
        className={`shrink-0 w-9 h-9 flex items-center justify-center rounded-full transition-all ${
          canSend
            ? 'active:scale-95 bg-ink text-canvas'
            : 'bg-ink/10 text-ink/30'
        }`}
      >
        {sending ? (
          <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="31.4 31.4"
            />
          </svg>
        ) : (
          <Send className="w-4 h-4" strokeWidth={2} />
        )}
      </button>
    </div>
  );
}
