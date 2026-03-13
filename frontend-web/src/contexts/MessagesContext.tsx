import * as React from 'react';
import api from '../services/api';
import { getRealtimeStreamUrl } from '../services/realtime';
import { useAuthStore } from '../store/authStore';

export interface MessageContact {
  id: string;
  email: string;
  role: string;
  firstName: string;
  lastName: string;
}

export interface ConversationSummary {
  id: string;
  conversationType: string;
  directKey: string;
  updatedAt: string;
  participant: MessageContact | null;
  latestMessage: {
    id: string;
    body: string;
    createdAt: string;
    senderId: string;
  } | null;
  unreadCount: number;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  senderFirstName: string;
  senderLastName: string;
  senderEmail: string;
}

interface MessagesContextValue {
  conversations: ConversationSummary[];
  unreadCount: number;
  isLoadingConversations: boolean;
  activeConversationId: string | null;
  activeConversation: ConversationSummary | null;
  activeMessages: ConversationMessage[];
  isLoadingMessages: boolean;
  isSending: boolean;
  refreshConversations: () => Promise<void>;
  selectConversation: (conversationId: string) => Promise<void>;
  startConversation: (participantId: string) => Promise<ConversationSummary>;
  sendMessage: (body: string) => Promise<void>;
  searchContacts: (search?: string) => Promise<MessageContact[]>;
}

const MessagesContext = React.createContext<MessagesContextValue | undefined>(undefined);

const mapContact = (record: any): MessageContact => ({
  id: record.id,
  email: record.email,
  role: record.role,
  firstName: record.first_name ?? record.firstName ?? '',
  lastName: record.last_name ?? record.lastName ?? '',
});

const mapConversation = (record: any): ConversationSummary => ({
  id: record.id,
  conversationType: record.conversationType ?? record.conversation_type ?? 'direct',
  directKey: record.directKey ?? record.direct_key ?? '',
  updatedAt: record.updatedAt ?? record.updated_at,
  participant: record.participant ? mapContact(record.participant) : null,
  latestMessage: record.latestMessage
    ? {
        id: record.latestMessage.id,
        body: record.latestMessage.body,
        createdAt: record.latestMessage.createdAt ?? record.latestMessage.created_at,
        senderId: record.latestMessage.senderId ?? record.latestMessage.sender_id,
      }
    : null,
  unreadCount: Number(record.unreadCount ?? record.unread_count ?? 0),
});

const mapMessage = (record: any): ConversationMessage => ({
  id: record.id,
  conversationId: record.conversationId ?? record.conversation_id,
  senderId: record.senderId ?? record.sender_id,
  body: record.body,
  createdAt: record.createdAt ?? record.created_at,
  senderFirstName: record.senderFirstName ?? record.sender_first_name ?? '',
  senderLastName: record.senderLastName ?? record.sender_last_name ?? '',
  senderEmail: record.senderEmail ?? record.sender_email ?? '',
});

const sortConversations = (conversations: ConversationSummary[]) =>
  [...conversations].sort((left, right) => {
    const leftTime = new Date(left.latestMessage?.createdAt || left.updatedAt).getTime();
    const rightTime = new Date(right.latestMessage?.createdAt || right.updatedAt).getTime();
    return rightTime - leftTime;
  });

const upsertMessage = (messages: ConversationMessage[], nextMessage: ConversationMessage) => {
  const existingIndex = messages.findIndex((message) => message.id === nextMessage.id);
  if (existingIndex === -1) {
    return [...messages, nextMessage].sort(
      (left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
    );
  }

  return messages.map((message, index) => (index === existingIndex ? nextMessage : message));
};

export const MessagesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const currentUserId = useAuthStore((state) => state.user?.id || null);
  const [conversations, setConversations] = React.useState<ConversationSummary[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [isLoadingConversations, setIsLoadingConversations] = React.useState(false);
  const [activeConversationId, setActiveConversationId] = React.useState<string | null>(null);
  const [activeMessages, setActiveMessages] = React.useState<ConversationMessage[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const conversationsRef = React.useRef<ConversationSummary[]>([]);
  const activeConversationIdRef = React.useRef<string | null>(null);
  const currentUserIdRef = React.useRef<string | null>(null);

  conversationsRef.current = conversations;
  activeConversationIdRef.current = activeConversationId;
  currentUserIdRef.current = currentUserId;

  const resetState = React.useCallback(() => {
    setConversations((current) => (current.length === 0 ? current : []));
    setUnreadCount((current) => (current === 0 ? current : 0));
    setIsLoadingConversations((current) => (current ? false : current));
    activeConversationIdRef.current = null;
    setActiveConversationId((current) => (current === null ? current : null));
    setActiveMessages((current) => (current.length === 0 ? current : []));
    setIsLoadingMessages((current) => (current ? false : current));
    setIsSending((current) => (current ? false : current));
  }, []);

  const refreshConversations = React.useCallback(async () => {
    if (!isAuthenticated) {
      setIsLoadingConversations(false);
      return;
    }

    setIsLoadingConversations(true);
    try {
      const response = await api.get('/messages/conversations');
      const nextConversations = sortConversations((response.data.conversations || []).map(mapConversation));
      setConversations(nextConversations);
      setUnreadCount(Number(response.data.unreadMessageCount || 0));

      if (
        activeConversationIdRef.current &&
        !nextConversations.some((conversation) => conversation.id === activeConversationIdRef.current)
      ) {
        setActiveConversationId(null);
        setActiveMessages([]);
      }
    } catch (error) {
      console.error('Failed to load conversations', error);
    } finally {
      setIsLoadingConversations(false);
    }
  }, [isAuthenticated]);

  const loadConversationMessages = React.useCallback(
    async (conversationId: string) => {
      if (!isAuthenticated) {
        setIsLoadingMessages(false);
        return;
      }

      setIsLoadingMessages(true);
      try {
        const response = await api.get(`/messages/conversations/${conversationId}/messages`, {
          params: { limit: 200 },
        });
        if (activeConversationIdRef.current !== conversationId) {
          return;
        }

        setActiveMessages((response.data || []).map(mapMessage));
      } catch (error) {
        console.error('Failed to load messages', error);
      } finally {
        if (activeConversationIdRef.current === conversationId) {
          setIsLoadingMessages(false);
        }
      }
    },
    [isAuthenticated]
  );

  const markConversationRead = React.useCallback(
    async (conversationId: string) => {
      const targetConversation = conversationsRef.current.find((conversation) => conversation.id === conversationId);
      if (!targetConversation || targetConversation.unreadCount === 0) {
        return;
      }

      try {
        await api.patch(`/messages/conversations/${conversationId}/read`);
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === conversationId ? { ...conversation, unreadCount: 0 } : conversation
          )
        );
        setUnreadCount((current) => Math.max(0, current - targetConversation.unreadCount));
      } catch (error) {
        console.error('Failed to mark conversation as read', error);
      }
    },
    []
  );

  const selectConversation = React.useCallback(
    async (conversationId: string) => {
      activeConversationIdRef.current = conversationId;
      setActiveConversationId((current) => (current === conversationId ? current : conversationId));
      await Promise.all([loadConversationMessages(conversationId), markConversationRead(conversationId)]);
    },
    [loadConversationMessages, markConversationRead]
  );

  const startConversation = React.useCallback(
    async (participantId: string) => {
      const response = await api.post('/messages/conversations', { participantId });
      const conversation = mapConversation(response.data);

      setConversations((current) => {
        const deduped = current.filter((entry) => entry.id !== conversation.id);
        return sortConversations([conversation, ...deduped]);
      });
      activeConversationIdRef.current = conversation.id;
      setActiveConversationId(conversation.id);
      await loadConversationMessages(conversation.id);
      return conversation;
    },
    [loadConversationMessages]
  );

  const sendMessage = React.useCallback(
    async (body: string) => {
      const nextBody = body.trim();
      if (!activeConversationId || !nextBody) {
        return;
      }

      setIsSending(true);
      try {
        const response = await api.post(`/messages/conversations/${activeConversationId}/messages`, { body: nextBody });
        const createdMessage = mapMessage(response.data);
        setActiveMessages((current) => upsertMessage(current, createdMessage));
        await refreshConversations();
      } catch (error) {
        console.error('Failed to send message', error);
        throw error;
      } finally {
        setIsSending(false);
      }
    },
    [activeConversationId, refreshConversations]
  );

  const searchContacts = React.useCallback(async (search?: string) => {
    const response = await api.get('/messages/contacts', {
      params: search?.trim() ? { search: search.trim() } : undefined,
    });

    return (response.data || []).map(mapContact);
  }, []);

  React.useEffect(() => {
    if (
      !hasHydrated ||
      !isAuthenticated ||
      !accessToken ||
      typeof window === 'undefined' ||
      typeof EventSource === 'undefined'
    ) {
      return;
    }

    const stream = new EventSource(getRealtimeStreamUrl(accessToken));

    const handleMessageCreated = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data || '{}') as {
          conversationId?: string;
          message?: unknown;
        };

        if (!payload.conversationId || !payload.message) {
          return;
        }

        const incomingMessage = mapMessage(payload.message);
        void refreshConversations();

        if (payload.conversationId === activeConversationIdRef.current) {
          setActiveMessages((current) => upsertMessage(current, incomingMessage));

          if (incomingMessage.senderId !== currentUserIdRef.current) {
            void markConversationRead(payload.conversationId);
          }
        }
      } catch (error) {
        console.error('Failed to process realtime message event', error);
      }
    };

    stream.addEventListener('message.created', handleMessageCreated as EventListener);

    return () => {
      stream.removeEventListener('message.created', handleMessageCreated as EventListener);
      stream.close();
    };
  }, [accessToken, hasHydrated, isAuthenticated, markConversationRead, refreshConversations]);

  React.useEffect(() => {
    if (!hasHydrated) {
      return;
    }

    if (!isAuthenticated) {
      resetState();
      return;
    }

    void refreshConversations();

    if (activeConversationId) {
      void Promise.all([loadConversationMessages(activeConversationId), markConversationRead(activeConversationId)]);
    }

    const intervalId = window.setInterval(() => {
      void refreshConversations();
      if (activeConversationId) {
        void Promise.all([loadConversationMessages(activeConversationId), markConversationRead(activeConversationId)]);
      }
    }, 15000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    activeConversationId,
    hasHydrated,
    isAuthenticated,
    loadConversationMessages,
    markConversationRead,
    refreshConversations,
    resetState,
  ]);

  const activeConversation = React.useMemo(
    () => conversations.find((conversation) => conversation.id === activeConversationId) || null,
    [activeConversationId, conversations]
  );

  const value = React.useMemo(
    () => ({
      conversations,
      unreadCount,
      isLoadingConversations,
      activeConversationId,
      activeConversation,
      activeMessages,
      isLoadingMessages,
      isSending,
      refreshConversations,
      selectConversation,
      startConversation,
      sendMessage,
      searchContacts,
    }),
    [
      activeConversation,
      activeConversationId,
      activeMessages,
      conversations,
      isLoadingConversations,
      isLoadingMessages,
      isSending,
      refreshConversations,
      sendMessage,
      searchContacts,
      selectConversation,
      startConversation,
      unreadCount,
    ]
  );

  return <MessagesContext.Provider value={value}>{children}</MessagesContext.Provider>;
};

export const useMessages = () => {
  const context = React.useContext(MessagesContext);
  if (!context) {
    throw new Error('useMessages must be used within MessagesProvider');
  }

  return context;
};
