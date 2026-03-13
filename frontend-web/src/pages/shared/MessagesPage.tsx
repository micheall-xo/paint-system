import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  Forum as ForumIcon,
  MarkChatRead as MarkChatReadIcon,
  PersonAddAlt as PersonAddAltIcon,
  Refresh as RefreshIcon,
  Send as SendIcon,
} from '@mui/icons-material';
import { ConversationSummary, MessageContact, useMessages } from '../../contexts/MessagesContext';
import { useAuthStore } from '../../store/authStore';

const getDisplayName = (entity: { firstName: string; lastName: string; email: string }) => {
  const fullName = [entity.firstName, entity.lastName].filter(Boolean).join(' ').trim();
  return fullName || entity.email;
};

const getInitials = (entity: { firstName: string; lastName: string; email: string }) => {
  const initials = [entity.firstName?.[0], entity.lastName?.[0]].filter(Boolean).join('').toUpperCase();
  return initials || entity.email.slice(0, 2).toUpperCase();
};

const sortContacts = (contacts: MessageContact[]) =>
  [...contacts].sort((left, right) => getDisplayName(left).localeCompare(getDisplayName(right)));

const MessagesPage: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const {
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
  } = useMessages();
  const [searchParams, setSearchParams] = useSearchParams();
  const [composerValue, setComposerValue] = React.useState('');
  const [contactDialogOpen, setContactDialogOpen] = React.useState(false);
  const [contactSearch, setContactSearch] = React.useState('');
  const deferredContactSearch = React.useDeferredValue(contactSearch);
  const [contacts, setContacts] = React.useState<MessageContact[]>([]);
  const [isLoadingContacts, setIsLoadingContacts] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const messageEndRef = React.useRef<HTMLDivElement | null>(null);

  const requestedConversationId = searchParams.get('conversation');

  React.useEffect(() => {
    if (!requestedConversationId || requestedConversationId === activeConversationId) {
      return;
    }

    void selectConversation(requestedConversationId);
  }, [activeConversationId, requestedConversationId, selectConversation]);

  React.useEffect(() => {
    if (!contactDialogOpen) {
      return;
    }

    let cancelled = false;

    const loadContacts = async () => {
      setIsLoadingContacts(true);
      try {
        const response = await searchContacts(deferredContactSearch);
        if (!cancelled) {
          setContacts(sortContacts(response));
        }
      } catch {
        if (!cancelled) {
          setStatusMessage('Unable to load teammates right now.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingContacts(false);
        }
      }
    };

    void loadContacts();

    return () => {
      cancelled = true;
    };
  }, [contactDialogOpen, deferredContactSearch, searchContacts]);

  React.useEffect(() => {
    if (!activeConversationId) {
      return;
    }

    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversationId, activeMessages.length]);

  const handleOpenConversation = async (conversationId: string) => {
    setStatusMessage(null);
    await selectConversation(conversationId);
    setSearchParams({ conversation: conversationId });
  };

  const handleStartConversation = async (participantId: string) => {
    setStatusMessage(null);
    try {
      const conversation = await startConversation(participantId);
      setContactDialogOpen(false);
      setContactSearch('');
      setSearchParams({ conversation: conversation.id });
    } catch {
      setStatusMessage('Unable to start that conversation.');
    }
  };

  const handleSendMessage = async () => {
    const nextBody = composerValue.trim();
    if (!nextBody) {
      return;
    }

    setStatusMessage(null);
    try {
      await sendMessage(nextBody);
      setComposerValue('');
    } catch {
      setStatusMessage('Your message was not sent. Try again.');
    }
  };

  const renderConversationPreview = (conversation: ConversationSummary) => {
    const participant = conversation.participant;
    if (!participant) {
      return null;
    }

    return (
      <ListItemButton
        key={conversation.id}
        selected={conversation.id === activeConversationId}
        onClick={() => {
          void handleOpenConversation(conversation.id);
        }}
        alignItems="flex-start"
        sx={{
          borderRadius: 2,
          mb: 0.75,
          alignItems: 'stretch',
        }}
      >
        <ListItemAvatar>
          <Badge
            color="primary"
            badgeContent={conversation.unreadCount}
            invisible={conversation.unreadCount === 0}
            overlap="circular"
          >
            <Avatar>{getInitials(participant)}</Avatar>
          </Badge>
        </ListItemAvatar>
        <ListItemText
          primary={
            <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {getDisplayName(participant)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatDistanceToNow(new Date(conversation.latestMessage?.createdAt || conversation.updatedAt), {
                  addSuffix: true,
                })}
              </Typography>
            </Stack>
          }
          secondary={
            <Stack spacing={0.5} sx={{ mt: 0.5 }}>
              <Typography variant="body2" color="text.secondary" noWrap>
                {conversation.latestMessage?.body || 'No messages yet. Start the conversation.'}
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center">
                <Chip size="small" label={participant.role.replace('_', ' ')} />
                {conversation.unreadCount > 0 && (
                  <Chip size="small" color="primary" label={`${conversation.unreadCount} new`} />
                )}
              </Stack>
            </Stack>
          }
        />
      </ListItemButton>
    );
  };

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', md: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Messages
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Real-time messaging with other accounts inside the app.
          </Typography>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={refreshConversations}>
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<PersonAddAltIcon />}
            onClick={() => {
              setStatusMessage(null);
              setContactDialogOpen(true);
            }}
          >
            New message
          </Button>
        </Stack>
      </Stack>

      {statusMessage && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {statusMessage}
        </Alert>
      )}

      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2.5} alignItems="stretch">
        <Paper sx={{ width: { xs: '100%', lg: 360 }, overflow: 'hidden' }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2.5, py: 2 }}>
            <Typography variant="h6">Conversations</Typography>
            <Chip
              color={unreadCount > 0 ? 'primary' : 'default'}
              label={unreadCount > 0 ? `${unreadCount} unread` : 'Caught up'}
            />
          </Stack>
          <Divider />

          {isLoadingConversations ? (
            <Box sx={{ minHeight: 260, display: 'grid', placeItems: 'center' }}>
              <CircularProgress />
            </Box>
          ) : conversations.length === 0 ? (
            <Box sx={{ p: 3, textAlign: 'center' }}>
              <ForumIcon color="disabled" sx={{ fontSize: 40, mb: 1 }} />
              <Typography variant="h6" gutterBottom>
                No conversations yet
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Start a conversation with another account to message them directly inside the app.
              </Typography>
              <Button variant="contained" onClick={() => setContactDialogOpen(true)}>
                Start chatting
              </Button>
            </Box>
          ) : (
            <List disablePadding sx={{ p: 1.25 }}>
              {conversations.map(renderConversationPreview)}
            </List>
          )}
        </Paper>

        <Paper sx={{ flex: 1, minHeight: 620, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {activeConversation?.participant ? (
            <>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                sx={{ px: 2.5, py: 2, bgcolor: 'background.default' }}
              >
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Avatar>{getInitials(activeConversation.participant)}</Avatar>
                  <Box>
                    <Typography variant="h6">{getDisplayName(activeConversation.participant)}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {activeConversation.participant.email} | {activeConversation.participant.role.replace('_', ' ')}
                    </Typography>
                  </Box>
                </Stack>
                <Chip
                  icon={<MarkChatReadIcon />}
                  label={activeConversation.unreadCount > 0 ? `${activeConversation.unreadCount} unread` : 'Open'}
                  color={activeConversation.unreadCount > 0 ? 'primary' : 'default'}
                />
              </Stack>
              <Divider />

              <Box sx={{ flex: 1, overflowY: 'auto', px: 2, py: 2.5 }}>
                {isLoadingMessages ? (
                  <Box sx={{ minHeight: 260, display: 'grid', placeItems: 'center' }}>
                    <CircularProgress />
                  </Box>
                ) : activeMessages.length === 0 ? (
                  <Box sx={{ minHeight: 260, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
                    <Box>
                      <Typography variant="h6" gutterBottom>
                        No messages in this conversation yet
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Send the first message to begin chatting with {getDisplayName(activeConversation.participant)}.
                      </Typography>
                    </Box>
                  </Box>
                ) : (
                  <Stack spacing={1.5}>
                    {activeMessages.map((message) => {
                      const isOwnMessage = message.senderId === user?.id;
                      const senderEntity = {
                        firstName: message.senderFirstName,
                        lastName: message.senderLastName,
                        email: message.senderEmail,
                      };

                      return (
                        <Box
                          key={message.id}
                          sx={{
                            display: 'flex',
                            justifyContent: isOwnMessage ? 'flex-end' : 'flex-start',
                          }}
                        >
                          <Paper
                            sx={{
                              maxWidth: { xs: '90%', md: '72%' },
                              px: 2,
                              py: 1.5,
                              bgcolor: isOwnMessage ? 'primary.main' : 'background.default',
                              color: isOwnMessage ? 'primary.contrastText' : 'text.primary',
                              borderRadius: 3,
                            }}
                          >
                            <Typography variant="caption" sx={{ opacity: 0.85 }}>
                              {isOwnMessage ? 'You' : getDisplayName(senderEntity)}
                            </Typography>
                            <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                              {message.body}
                            </Typography>
                            <Typography variant="caption" sx={{ display: 'block', mt: 1, opacity: 0.75 }}>
                              {formatDistanceToNow(new Date(message.createdAt), { addSuffix: true })}
                            </Typography>
                          </Paper>
                        </Box>
                      );
                    })}
                    <Box ref={messageEndRef} />
                  </Stack>
                )}
              </Box>

              <Divider />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ p: 2 }}>
                <TextField
                  value={composerValue}
                  onChange={(event) => setComposerValue(event.target.value)}
                  placeholder="Type a message"
                  fullWidth
                  multiline
                  minRows={2}
                  maxRows={5}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                />
                <Button
                  variant="contained"
                  endIcon={<SendIcon />}
                  onClick={() => {
                    void handleSendMessage();
                  }}
                  disabled={isSending || composerValue.trim().length === 0}
                  sx={{ minWidth: { xs: '100%', sm: 140 } }}
                >
                  {isSending ? 'Sending...' : 'Send'}
                </Button>
              </Stack>
            </>
          ) : (
            <Box sx={{ flex: 1, display: 'grid', placeItems: 'center', p: 4, textAlign: 'center' }}>
              <Box>
                <ForumIcon color="disabled" sx={{ fontSize: 52, mb: 1.5 }} />
                <Typography variant="h5" gutterBottom>
                  Select a conversation
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Choose a conversation from the left, or start a new one to message another account.
                </Typography>
                <Button variant="contained" onClick={() => setContactDialogOpen(true)}>
                  New message
                </Button>
              </Box>
            </Box>
          )}
        </Paper>
      </Stack>

      <Dialog open={contactDialogOpen} onClose={() => setContactDialogOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Start a new conversation</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            label="Find people"
            value={contactSearch}
            onChange={(event) => setContactSearch(event.target.value)}
            fullWidth
            sx={{ mb: 2 }}
          />

          {isLoadingContacts ? (
            <Box sx={{ minHeight: 220, display: 'grid', placeItems: 'center' }}>
              <CircularProgress />
            </Box>
          ) : contacts.length === 0 ? (
            <Box sx={{ minHeight: 220, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
              <Box>
                <Typography variant="h6" gutterBottom>
                  No matching accounts
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Try a different name or email address.
                </Typography>
              </Box>
            </Box>
          ) : (
            <List disablePadding>
              {contacts.map((contact) => (
                <ListItemButton
                  key={contact.id}
                  onClick={() => {
                    void handleStartConversation(contact.id);
                  }}
                  sx={{ borderRadius: 2, mb: 0.75 }}
                >
                  <ListItemAvatar>
                    <Avatar>{getInitials(contact)}</Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={getDisplayName(contact)}
                    secondary={
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{ mt: 0.25 }}>
                        <Typography variant="body2" color="text.secondary">
                          {contact.email}
                        </Typography>
                        <Chip size="small" label={contact.role.replace('_', ' ')} />
                      </Stack>
                    }
                  />
                </ListItemButton>
              ))}
            </List>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
};

export default MessagesPage;
