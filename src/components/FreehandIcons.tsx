import type { SVGProps } from 'react';

// Streamline Freehand Duotone (CC BY 4.0). The shared sprite inherits both theme colors.
function freehand(id: string) {
  return function FreehandIcon({ size = 20, className = '', ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
    return (
      <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24"
        className={'freehand-icon shrink-0 ' + className} {...props}>
        <use href={'/freehand.svg#' + id} />
      </svg>
    );
  };
}

export const Settings = freehand('Settings');
export const Bell = freehand('Bell');
export const Moon = freehand('Moon');
export const Sun = freehand('Sun');
export const Sparkles = freehand('Sparkles');
export const Home = freehand('Home');
export const CalendarDays = freehand('CalendarDays');
export const FolderKanban = freehand('FolderKanban');
export const FileText = freehand('FileText');
export const ListChecks = freehand('ListChecks');
export const Search = freehand('Search');
export const LogIn = freehand('LogIn');
export const LogOut = freehand('LogOut');
export const Mail = freehand('Mail');
export const Loader2 = freehand('Loader2');
export const Download = freehand('Download');
export const Pencil = freehand('Pencil');
export const Trash2 = freehand('Trash2');
export const RotateCcw = freehand('RotateCcw');
export const Highlighter = freehand('Highlighter');
export const List = freehand('List');
export const RemoveFormatting = freehand('RemoveFormatting');
export const History = freehand('History');
export const AlertTriangle = freehand('AlertTriangle');
export const MessageSquarePlus = freehand('MessageSquarePlus');
export const CalendarClock = freehand('CalendarClock');
export const Clock = freehand('Clock');
export const Pin = freehand('Pin');
export const Mic = freehand('Mic');
export const Copy = freehand('Copy');
export const Plus = freehand('Plus');
export const X = freehand('X');
export const MicOff = freehand('MicOff');
export const Cloud = freehand('Cloud');
export const CheckCircle2 = freehand('CheckCircle2');
export const Sunset = freehand('Sunset');
export const MoreHorizontal = freehand('MoreHorizontal');
export const CalendarArrowUp = freehand('CalendarArrowUp');
export const Check = freehand('Check');
