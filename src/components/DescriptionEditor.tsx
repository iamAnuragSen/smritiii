import { Highlighter, List, RemoveFormatting } from './FreehandIcons';
import { Bold, Italic } from 'lucide-react';
import { useEffect } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import { cleanDescription } from './Description';

interface Props {
  id: string;
  label: string;
  value: string;
  html?: string;
  placeholder: string;
  invalid?: boolean;
  onChange: (text: string, html: string) => void;
}

function content(text: string, html?: string) {
  if (html && typeof html === 'string') return cleanDescription(html);
  return {
    type: 'doc',
    content: text.split('\n').map(line => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : [],
    })),
  };
}

export default function DescriptionEditor({id, label, value, html, placeholder, invalid, onChange}: Props) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        blockquote: false, code: false, codeBlock: false, heading: false,
        horizontalRule: false, link: false, orderedList: false, trailingNode: false, strike: false, underline: false,
      }),
      Highlight,
    ],
    content: content(value, html),
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        id, role: 'textbox', 'aria-label': label, 'aria-multiline': 'true',
        class: 'rich-description min-h-20 max-h-56 overflow-y-auto px-3 py-2.5 text-sm leading-relaxed text-label outline-none',
      },
    },
    onUpdate({editor}) {
      const lines: string[] = [];
      editor.state.doc.descendants((node, _pos, parent) => {
        if (node.isTextblock) {
          const prefix = parent?.type.name === 'listItem' ? '• ' : '';
          lines.push(prefix + node.textBetween(0, node.content.size, '', '\n'));
        }
      });
      onChange(editor.isEmpty ? '' : lines.join('\n'), editor.getHTML());
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed || editor.getHTML() === html) return;
    editor.commands.setContent(content(value, html), { emitUpdate: false });
  }, [editor, value, html]);

  if (!editor || editor.isDestroyed) return null;
  const tools = [
    { name: 'Bold', shortcut: 'Ctrl/⌘ B', active: editor.isActive('bold'), Icon: Bold, run: () => editor.chain().focus().toggleBold().run() },
    { name: 'Italic', shortcut: 'Ctrl/⌘ I', active: editor.isActive('italic'), Icon: Italic, run: () => editor.chain().focus().toggleItalic().run() },
    { name: 'Highlight', shortcut: 'Ctrl/⌘ Shift H', active: editor.isActive('highlight'), Icon: Highlighter, run: () => editor.chain().focus().toggleHighlight().run() },
    { name: 'Bullet list', shortcut: 'Ctrl/⌘ Shift 8', active: editor.isActive('bulletList'), Icon: List, run: () => editor.chain().focus().toggleBulletList().run() },
    { name: 'Clear formatting', shortcut: '', active: undefined, Icon: RemoveFormatting, run: () => editor.chain().focus().unsetAllMarks().clearNodes().run() },
  ];

  return (
    <div className={'mt-1.5 overflow-hidden rounded-xl border bg-surface focus-within:ring-2 focus-within:ring-emphasis ' +
      (invalid ? 'border-edge' : 'border-edge focus-within:border-emphasis')}>
      <div role="group" aria-label={label + ' formatting'} className="flex items-center gap-1 border-b border-edge bg-tint px-2 py-1">
        {tools.map(({name, shortcut, active, Icon, run}) => (
          <button key={name} type="button" title={name + ' ' + shortcut} aria-label={name}
            aria-pressed={active} onMouseDown={e => e.preventDefault()} onClick={run}
            className={'inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors focus-visible:outline-emphasis ' +
              (active ? 'bg-acid text-ink' : 'text-label hover:bg-tint') +
              (name === 'Clear formatting' ? ' ml-auto' : '')}>
            <Icon size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className="relative">
        {editor.isEmpty && <span aria-hidden="true" className="pointer-events-none absolute inset-x-3 top-2.5 text-sm leading-relaxed text-secondary">{placeholder}</span>}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
