import { addDoc, collection } from 'firebase/firestore';
import { firestore } from './firebase';
import type { CallReport, TranscriptLine } from '../types';

export async function createCallReport(params: {
  callId: string;
  callType: CallReport['callType'];
  reporterUid?: string | null;
  reporterDeviceId?: string | null;
  reportedUserId?: string | null;
  topicId?: string | null;
  reason: string;
  note?: string;
  transcriptSnapshot?: TranscriptLine[];
  elapsedSec?: number;
}): Promise<string | null> {
  const db = firestore();
  if (!db) return null;
  const payload: Omit<CallReport, 'id'> = {
    callId: params.callId,
    callType: params.callType,
    reporterUid: params.reporterUid ?? null,
    reporterDeviceId: params.reporterDeviceId ?? null,
    reportedUserId: params.reportedUserId ?? null,
    topicId: params.topicId ?? null,
    reason: params.reason,
    note: params.note?.trim() || '',
    transcriptSnapshot: (params.transcriptSnapshot ?? []).slice(-20),
    elapsedSec: params.elapsedSec ?? 0,
    status: 'open',
    createdAt: Date.now(),
  };
  const ref = await addDoc(collection(db, 'reports'), payload);
  return ref.id;
}
