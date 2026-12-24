import DOMPurify from 'dompurify';

// Both pasted and remotely stored markup are untrusted.
export function cleanDescription(html: string) {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'br', 'ul', 'li', 'b', 'strong', 'i', 'em', 'mark'],
    ALLOWED_ATTR: [],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

export function Description({ text, html }: { text: string; html?: string }) {
  if (!html || typeof html !== 'string') {
    return <span className="whitespace-pre-wrap break-words">{text}</span>;
  }
  return <div className="rich-description" dangerouslySetInnerHTML={{ __html: cleanDescription(html) }} />;
}
