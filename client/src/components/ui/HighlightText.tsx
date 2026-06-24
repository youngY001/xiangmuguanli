import { memo } from 'react';
import type { FC } from 'react';

interface HighlightTextProps {
  text: string;
  highlight: string;
}

const HighlightText: FC<HighlightTextProps> = memo(({ text, highlight }) => {
  if (!highlight || !highlight.trim()) return <>{text}</>;

  const escaped = highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  const lowerH = highlight.toLowerCase();

  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === lowerH ? (
          <mark
            key={i}
            style={{
              background: '#ffd666',
              padding: '0 2px',
              borderRadius: 2,
              color: '#1a1a1a',
            }}
          >
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
});

HighlightText.displayName = 'HighlightText';

export default HighlightText;