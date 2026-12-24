import type {
  AiPlanSuggestion,
  AiRefineMode,
  FollowUpTone,
  ReportFormatType,
} from '../types/jobEntry';

export interface AiStatusResponse {
  available: boolean;
  reason?: string;
}

export interface ExtractedRawTask {
  title: string;
  projectName: string;
  update: string;
  plannedDate?: string;
  eta?: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'planned' | 'in_progress' | 'blocked' | 'completed';
  progress: number;
  estimatedMinutes?: number;
  nextAction?: string;
  waitingOn?: string;
  followUpAt?: string;
  needsClarification?: boolean;
  clarificationQuestions?: string[];
}

export interface AiApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: 'unavailable' | 'rate_limited' | 'bad_response' | 'network';
}

async function postJson<T>(url: string, body: unknown): Promise<AiApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const code =
        res.status === 503
          ? 'unavailable'
          : res.status === 429
            ? 'rate_limited'
            : 'bad_response';
      return {
        ok: false,
        code,
        error:
          (json && typeof json.error === 'string' && json.error) ||
          `AI request failed (${res.status}).`,
      };
    }

    return { ok: true, data: json as T };
  } catch (err) {
    return {
      ok: false,
      code: 'network',
      error: err instanceof Error ? err.message : 'Unable to reach the server.',
    };
  }
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) return { available: false, reason: 'AI service unavailable.' };
    const data = (await res.json()) as Partial<AiStatusResponse>;
    return { available: Boolean(data.available), reason: data.reason };
  } catch {
    return { available: false, reason: 'Unable to check AI service status.' };
  }
}

export function extractTasksWithAi(payload: {
  input: string;
  todayIso: string;
  existingProjects: string[];
  workingDays: number[];
}): Promise<AiApiResult<{ tasks: ExtractedRawTask[] }>> {
  return postJson('/api/ai/extract-tasks', payload);
}

export function planDayWithAi(payload: {
  todayIso: string;
  availableMinutes: number;
  tasks: Array<{
    id: string;
    usecase: string;
    project: string;
    eta: string;
    plannedDate: string;
    priority: string;
    status: string;
    progress: number;
    estimatedMinutes?: number;
    carryForwardCount?: number;
  }>;
}): Promise<AiApiResult<AiPlanSuggestion>> {
  return postJson('/api/ai/plan-day', payload);
}

export function draftFollowUpWithAi(payload: {
  tone: FollowUpTone;
  taskTitle: string;
  project: string;
  blockerTitle: string;
  blockerDescription: string;
  waitingOn: string;
  organization?: string;
  blockedSince: string;
  eta: string;
  lastFollowUpNote?: string;
}): Promise<AiApiResult<{ subject?: string; message: string }>> {
  return postJson('/api/ai/draft-followup', payload);
}

export function refineReportWithAi(payload: {
  draft: string;
  mode: AiRefineMode;
  format: ReportFormatType;
}): Promise<AiApiResult<{ refinedText: string }>> {
  return postJson('/api/ai/refine-report', payload);
}
