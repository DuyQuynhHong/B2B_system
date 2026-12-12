'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface BusinessContext {
  metric: 'inventory' | 'revenue' | 'profit';
  branchId: string;
  fromDate?: string | null;
  toDate?: string | null;
}

export interface AssistantAnswer {
  status: 'answered' | 'insufficient';
  text: string;
  interactionId?: string;
  explanation?: string;
  sources: { title: string; href: string }[];
  businessContext?: BusinessContext;
  attention?: {
    asOf: string;
    locationId?: string;
    locationKind?: 'branches' | 'warehouses';
    kind?: 'deliveries' | 'stock';
    page?: number;
  };
  attentionComparison?: {
    asOf: string;
    branchIds?: string[];
    selectionKind?: 'deliveries' | 'stock';
    deliveryLeadBranchId?: string | null;
    stockLeadBranchId?: string | null;
  };
  reassignment?: ReassignmentProposal;
  steps?: string[];
  rewritten?: string;
  /** What the assistant did, in order ("Tìm trong tài liệu hướng dẫn (RAG)", "Tự kiểm tra: …"). */
  activity?: AssistantActivity[];
  /** Documents behind the "[n]" markers in `text`. */
  references?: AssistantReference[];
}

export interface AssistantActivity {
  label: string;
  detail?: string;
}

export interface AssistantReference {
  n: number;
  title: string;
  heading?: string;
  href: string;
  quote?: string;
}

export interface ReassignmentProposal {
  orderCode: string;
  branch: string;
  failureReason?: string | null;
  previousAssignee?: string | null;
  employees: { id: string; fullName: string }[];
}

export interface AssistantTurn {
  question: string;
  answer: AssistantAnswer;
}

export type AssistantRating = 'up' | 'down';

// Long chats are trimmed so sessionStorage stays small; follow-ups only use the last turns.
const maxStoredTurns = 40;

interface AssistantChatState {
  owner: string | null;
  conversationId: string;
  open: boolean;
  draft: string;
  turns: AssistantTurn[];
  ratings: Record<string, AssistantRating>;
  claim: (owner: string) => void;
  setOpen: (open: boolean) => void;
  setDraft: (draft: string) => void;
  addTurn: (conversationId: string, turn: AssistantTurn) => void;
  setRating: (interactionId: string, rating: AssistantRating) => void;
  startNew: () => void;
}

function newConversationId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

const emptyConversation = () => ({
  conversationId: newConversationId(),
  draft: '',
  turns: [] as AssistantTurn[],
  ratings: {} as Record<string, AssistantRating>,
});

/**
 * Keeps the management chat across page changes and reloads within the browser tab.
 * The chat belongs to one signed-in user; another user in the same tab starts empty.
 */
export const useAssistantChatStore = create<AssistantChatState>()(
  persist(
    (set) => ({
      owner: null,
      open: false,
      ...emptyConversation(),
      claim: (owner) =>
        set((state) =>
          state.owner === owner ? {} : { owner, open: false, ...emptyConversation() },
        ),
      setOpen: (open) => set({ open }),
      setDraft: (draft) => set({ draft }),
      addTurn: (conversationId, turn) =>
        set((state) =>
          state.conversationId === conversationId
            ? { turns: [...state.turns, turn].slice(-maxStoredTurns), draft: '' }
            : {},
        ),
      setRating: (interactionId, rating) =>
        set((state) => ({ ratings: { ...state.ratings, [interactionId]: rating } })),
      startNew: () => set(emptyConversation()),
    }),
    {
      name: 'ikiot-management-assistant',
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
      partialize: ({ owner, conversationId, open, draft, turns, ratings }) => ({
        owner,
        conversationId,
        open,
        draft,
        turns,
        ratings,
      }),
    },
  ),
);
