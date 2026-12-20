import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, Image, KeyboardAvoidingView, Alert, Keyboard } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import EmojiPicker from '../EmojiPicker';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api';
import { API_URL } from '../config';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme';
import { Avatar, TopBar } from '../components';
import { chatName, dayLabel, isSameDay, lastSeenText, timeOnly } from '../utils';

const PAGE = 20;

export default function ChatScreen({ route, navigation }) {
  const [conversation, setConversation] = useState(route.params.conversation);
  const [emoji, setEmoji] = useState(false);
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState(null); // null = search closed
  const [found, setFound] = useState([]);
  const { user, socket } = useAuth();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const cid = conversation._id;
  const other = conversation.isGroup ? null : conversation.members.find((m) => m && m._id !== user.id);
  const name = chatName(conversation, user.id);

  const [messages, setMessages] = useState([]); // newest first
  const [text, setText] = useState('');
  const [typers, setTypers] = useState({});
  const [online, setOnline] = useState(!!other?.isOnline);
  const [lastSeen, setLastSeen] = useState(other?.lastSeen);
  const [hasMore, setHasMore] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const loadingMore = useRef(false);
  const typingTimer = useRef(null);
  const lastTypingSent = useRef(0);
  const typerTimers = useRef({});

  // refresh the member list after returning from the Members screen
  useFocusEffect(useCallback(() => {
    api('/conversations').then((list) => {
      const fresh = list.find((x) => x._id === cid);
      if (fresh) {
        setConversation(fresh);
        const o = fresh.isGroup ? null : fresh.members.find((m) => m && m._id !== user.id);
        if (o) { setOnline(!!o.isOnline); setLastSeen(o.lastSeen); }
      }
    }).catch(() => {});
  }, [cid, user.id]));

  useEffect(() => {
    const q = query?.trim();
    setFound([]);
    if (!q) return;
    let stale = false;
    const t = setTimeout(() => api(`/messages/${cid}/search?q=${encodeURIComponent(q)}`)
      .then((r) => !stale && setFound(r)).catch(() => {}), 300);
    return () => { stale = true; clearTimeout(t); };
  }, [query, cid]);

  const markSeen = useCallback(() => socket?.emit('message:seen', { conversationId: cid }), [socket, cid]);

  const loadFirst = useCallback(async () => {
    try {
      const msgs = await api(`/messages/${cid}?limit=${PAGE}`);
      // merge, don't overwrite: a live message may have arrived while loading
      setMessages((p) => {
        const ids = new Set(msgs.map((m) => m._id));
        return [...p.filter((m) => !ids.has(m._id)), ...msgs]
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || (a._id < b._id ? 1 : -1));
      });
      setHasMore(msgs.length === PAGE);
      setLoadError('');
      markSeen();
    } catch (e) { setLoadError(e.message); }
    setLoaded(true);
  }, [cid, markSeen]);

  useEffect(() => { loadFirst(); }, [loadFirst]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (m) => {
      if (m.conversation !== cid) return;
      setMessages((p) => (p.find((x) => x._id === m._id) ? p : [m, ...p]));
      if (m.sender?._id !== user.id) markSeen();
    };
    const onStatus = ({ messageId, status }) => setMessages((p) => p.map((m) => (m._id === messageId ? { ...m, status } : m)));
    const onUpdated = (m) => {
      if (m.conversation !== cid) return;
      setMessages((p) => p.map((x) => (x._id === m._id ? { ...m, status: x.status } : x)));
      setFound((p) => (m.deleted ? p.filter((x) => x._id !== m._id) : p.map((x) => (x._id === m._id ? m : x))));
    };
    const onTyping = ({ conversationId, userId, isTyping }) => {
      if (conversationId !== cid || userId === user.id) return;
      const n = conversation.members.find((m) => m && m._id === userId)?.name?.split(' ')[0] || 'Someone';
      clearTimeout(typerTimers.current[userId]);
      if (isTyping) // auto-clear if the "stopped typing" event never arrives
        typerTimers.current[userId] = setTimeout(() =>
          setTypers((t) => { const x = { ...t }; delete x[userId]; return x; }), 3000);
      setTypers((t) => { const x = { ...t }; isTyping ? (x[userId] = n) : delete x[userId]; return x; });
    };
    const onPresence = ({ userId, isOnline, lastSeen: ls }) => {
      if (other && userId === other._id) { setOnline(isOnline); if (ls) setLastSeen(ls); }
    };
    socket.on('message:new', onNew); socket.on('message:updated', onUpdated); socket.on('message:status', onStatus);
    socket.on('typing', onTyping); socket.on('presence', onPresence); socket.on('connect', markSeen);
    return () => {
      socket.off('message:new', onNew); socket.off('message:updated', onUpdated); socket.off('message:status', onStatus);
      socket.off('typing', onTyping); socket.off('presence', onPresence); socket.off('connect', markSeen);
    };
  }, [socket, cid, markSeen, conversation]);

  const typingNames = Object.values(typers);
  let sub;
  if (typingNames.length) sub = conversation.isGroup ? `${typingNames.join(', ')} typing...` : 'typing...';
  else if (conversation.isGroup) sub = `${conversation.members.length} members`;
  else sub = online ? 'online' : lastSeenText(lastSeen);
  const subAccent = typingNames.length > 0 || (!conversation.isGroup && online);

  const loadOlder = async () => {
    if (loadingMore.current || !hasMore || !messages.length) return;
    loadingMore.current = true;
    try {
      const oldest = messages[messages.length - 1];
      const older = await api(`/messages/${cid}?limit=${PAGE}&before=${encodeURIComponent(oldest.createdAt)}&beforeId=${oldest._id}`);
      setMessages((p) => {
        const ids = new Set(p.map((m) => m._id));
        return [...p, ...older.filter((m) => !ids.has(m._id))];
      });
      setHasMore(older.length === PAGE);
    } catch {}
    loadingMore.current = false;
  };

  const offline = () => !socket?.connected;
  const send = (payload) => {
    if (offline()) { Alert.alert('Not connected', 'Message not sent. Check your connection and try again.'); return false; }
    socket.emit('message:send', { conversationId: cid, ...payload }, (r) => r?.error && Alert.alert('Could not send', r.error));
    return true;
  };

  const onChange = (v) => {
    setText(v);
    if (Date.now() - lastTypingSent.current > 2000) { // at most once per 2s, not per keystroke
      lastTypingSent.current = Date.now();
      socket?.emit('typing', { conversationId: cid, isTyping: true });
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket?.emit('typing', { conversationId: cid, isTyping: false }), 1500);
  };

  const submit = () => {
    if (!text.trim()) return;
    if (offline()) { Alert.alert('Not connected', 'Check your connection and try again.'); return; }
    if (editing) {
      socket.emit('message:edit', { messageId: editing._id, text }, (r) => r?.error && Alert.alert('Could not edit', r.error));
      setEditing(null);
    } else if (!send({ text })) return;
    setText('');
    clearTimeout(typingTimer.current);
    socket?.emit('typing', { conversationId: cid, isTyping: false });
  };

  const actions = (m) => {
    if (m.sender?._id !== user.id || m.deleted) return;
    Alert.alert('Message', undefined, [
      { text: 'Cancel', style: 'cancel' },
      ...(m.text ? [{ text: 'Edit', onPress: () => { setEditing(m); setText(m.text); } }] : []),
      { text: 'Delete for everyone', style: 'destructive', onPress: () => {
        if (editing?._id === m._id) { setEditing(null); setText(''); }
        socket?.emit('message:delete', { messageId: m._id }, (r) => r?.error && Alert.alert('Could not delete', r.error));
      } },
    ], { cancelable: true });
  };

  const pickImage = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.fileSize && a.fileSize > 5 * 1024 * 1024) { Alert.alert('Photo too large', 'Please pick a photo under 5 MB.'); return; }
    const form = new FormData();
    form.append('image', { uri: a.uri, name: 'photo.jpg', type: a.mimeType || 'image/jpeg' });
    try { const { url } = await api('/messages/upload', { method: 'POST', form }); send({ image: url }); }
    catch (e) { Alert.alert('Could not send photo', e.message); }
  };

  const renderItem = ({ item, index }) => {
    const mine = item.sender?._id === user.id;
    const older = messages[index + 1];
    const newDay = !older || !isSameDay(older.createdAt, item.createdAt);
    const showName = conversation.isGroup && !mine && (newDay || older.sender?._id !== item.sender?._id);
    const sameAsOlder = older && !newDay && older.sender?._id === item.sender?._id;
    return (
      <View>
        {newDay && (
          <View style={{ alignSelf: 'center', backgroundColor: c.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, marginVertical: 12 }}>
            <Text style={{ fontSize: 12, color: c.sub, fontWeight: '600' }}>{dayLabel(item.createdAt)}</Text>
          </View>
        )}
        <TouchableOpacity activeOpacity={0.8} onLongPress={() => actions(item)} style={{
          alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '78%', marginHorizontal: 14, marginTop: sameAsOlder ? 2 : 8,
          backgroundColor: mine ? c.mine : c.other, borderRadius: 18, borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4,
          paddingHorizontal: item.image && !item.text ? 4 : 13, paddingTop: item.image && !item.text ? 4 : 8, paddingBottom: 6,
        }}>
          {showName && <Text style={{ fontSize: 12, fontWeight: '700', color: c.accent, marginBottom: 2 }}>{item.sender?.name || 'Unknown'}</Text>}
          {!!item.image && <Image source={{ uri: API_URL + item.image }} style={{ width: 220, height: 220, borderRadius: 14, marginBottom: item.text ? 6 : 2 }} />}
          {!!item.text && <Text style={{ fontSize: 16, color: mine ? c.mineText : c.otherText }}>{item.text}</Text>}
          {item.deleted && <Text style={{ fontSize: 15, fontStyle: 'italic', color: mine ? c.mineText : c.sub }}>This message was deleted</Text>}
          <View style={{ flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', marginTop: 2, paddingRight: item.image && !item.text ? 6 : 0 }}>
            <Text style={{ fontSize: 11, color: mine ? c.tick : c.sub }}>{item.edited && !item.deleted ? 'edited  ' : ''}{timeOnly(item.createdAt)}</Text>
            {mine && <Text style={{ fontSize: 11, marginLeft: 4, color: item.status === 'seen' ? c.tickSeen : c.tick }}>{item.status === 'sent' ? '\u2713' : '\u2713\u2713'}</Text>}
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  const canSend = text.trim().length > 0;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.chatBg }} behavior="padding">
      <TopBar onBack={() => navigation.goBack()}>
        <Avatar name={name} size={40} online={!conversation.isGroup && online} />
        <TouchableOpacity disabled={!conversation.isGroup} onPress={() => navigation.navigate('Members', { conversation })} style={{ marginLeft: 12, flex: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{name}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12, color: subAccent ? c.accent : c.sub, marginTop: 1 }}>{sub}</Text>
        </TouchableOpacity>
        <TouchableOpacity hitSlop={10} onPress={() => setQuery(query === null ? '' : null)}>
          <Text style={{ fontSize: 18 }}>{query === null ? '\uD83D\uDD0D' : '\u2715'}</Text>
        </TouchableOpacity>
      </TopBar>
      {query !== null ? (
        <View style={{ flex: 1 }}>
          <TextInput value={query} onChangeText={setQuery} autoFocus placeholder="Search messages" placeholderTextColor={c.sub}
            style={{ margin: 12, height: 44, borderRadius: 14, paddingHorizontal: 16, backgroundColor: c.surface, color: c.text }} />
          <FlatList data={found} keyExtractor={(m) => m._id} keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={{ textAlign: 'center', color: c.sub, marginTop: 30 }}>{query.trim() ? 'No messages found' : 'Type to search this chat'}</Text>}
            renderItem={({ item }) => (
              <View style={{ paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line }}>
                <Text style={{ fontSize: 12, color: c.sub }}>{item.sender?.name || 'Unknown'} · {dayLabel(item.createdAt)}, {timeOnly(item.createdAt)}</Text>
                <Text style={{ fontSize: 16, color: c.text, marginTop: 2 }}>{item.text}</Text>
              </View>
            )} />
        </View>
      ) : (<>
      <FlatList
        inverted
        data={messages}
        keyExtractor={(m) => m._id}
        renderItem={renderItem}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.3}
        contentContainerStyle={{ paddingVertical: 10 }}
        ListEmptyComponent={loaded ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 120, transform: [{ scaleY: -1 }] }}>
            <Text style={{ fontSize: 34 }}>{loadError ? '\u26A0\uFE0F' : '\uD83D\uDC4B'}</Text>
            <Text style={{ fontSize: 16, color: c.sub, marginTop: 8, textAlign: 'center', paddingHorizontal: 30 }}>
              {loadError ? 'Could not load messages.\n' + loadError : 'No messages yet. Say hello!'}
            </Text>
            {!!loadError && <Text onPress={loadFirst} style={{ color: c.accent, fontWeight: '700', marginTop: 14 }}>Tap to retry</Text>}
          </View>
        ) : null}
      />
      {editing && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12, backgroundColor: c.surface }}>
          <Text numberOfLines={1} style={{ flex: 1, color: c.sub }}>Editing: {editing.text}</Text>
          <Text onPress={() => { setEditing(null); setText(''); }} style={{ color: c.accent, marginLeft: 12 }}>Cancel</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 8, paddingBottom: emoji ? 8 : insets.bottom + 8, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
        <TouchableOpacity onPress={pickImage} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 24, color: c.sub, marginTop: -2 }}>+</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { Keyboard.dismiss(); setEmoji(!emoji); }} style={{ height: 42, justifyContent: 'center', marginLeft: 8 }}>
          <Text style={{ fontSize: 24 }}>{'\uD83D\uDE0A'}</Text>
        </TouchableOpacity>
        <TextInput value={text} onChangeText={onChange} onFocus={() => setEmoji(false)} placeholder="Message" placeholderTextColor={c.sub} multiline
          style={{ flex: 1, maxHeight: 110, minHeight: 42, backgroundColor: c.surface, borderRadius: 21, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, marginHorizontal: 8, fontSize: 16, color: c.text }} />
        <TouchableOpacity onPress={submit} disabled={!canSend} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: canSend ? c.accent : c.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: canSend ? '#fff' : c.sub, fontSize: 20, fontWeight: '700', marginTop: -2 }}>{'\u2191'}</Text>
        </TouchableOpacity>
      </View>
      {emoji && <EmojiPicker onPick={(e) => setText((t) => t + e)} />}
      </>)}
    </KeyboardAvoidingView>
  );
}
