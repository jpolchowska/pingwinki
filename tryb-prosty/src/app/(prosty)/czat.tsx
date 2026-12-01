import { useEffect, useRef, useState, type ComponentRef } from 'react';
import type { TextConversation } from '@elevenlabs/client';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, EventCard, Heading, color, examples, styles } from '../../ui';
import { eventContext, parseRecommendation } from '../../events';

const webChat = Platform.OS === 'web';
const agentId = process.env.EXPO_PUBLIC_ELEVENLABS_AGENT_ID?.trim() || 'agent_5401m8rvfzntf51bep1sy6bxxqj1';
type Message = { role: 'user' | 'agent'; text: string; cards?: ReturnType<typeof parseRecommendation>['cards'] };

export default function Chat() {
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState('');
  const session = useRef<TextConversation | null>(null);
  const active = useRef<symbol | null>(null);
  const sending = useRef(false);
  const history = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => () => {
    active.current = null;
    const conversation = session.current;
    session.current = null;
    void conversation?.endSession().catch(() => undefined);
  }, []);

  function append(role: Message['role'], text: string) {
    const content = role === 'agent' ? parseRecommendation(text) : { text };
    setMessages(previous => [...previous, { role, ...content }]);
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending.current) return;
    if (!webChat) {
      append('user', message);
      setDraft('');
      Keyboard.dismiss();
      return;
    }

    sending.current = true;
    setNotice('');
    let token = active.current;
    try {
      if (!session.current) {
        token = Symbol('conversation');
        active.current = token;
        setConnecting(true);
        const { Conversation } = await import('@elevenlabs/client');
        if (active.current !== token) return;
        const conversation = await Conversation.startSession({
          agentId,
          textOnly: true,
          connectionType: 'websocket',
          onMessage: ({ source, message: reply }) => {
            if (active.current === token && source === 'ai' && reply.trim()) append('agent', reply);
          },
          onDisconnect: () => {
            if (active.current !== token) return;
            session.current = null;
            setNotice('Rozmowa została rozłączona. Wyślij wiadomość, aby połączyć się ponownie.');
          },
          onError: () => {
            if (active.current === token) setNotice('Wystąpił błąd rozmowy. Spróbuj ponownie.');
          },
        });
        if (active.current !== token) {
          await conversation.endSession();
          return;
        }
        session.current = conversation;
        conversation.sendContextualUpdate(eventContext());
      }
      session.current.sendUserMessage(message);
      append('user', message);
      setDraft('');
      Keyboard.dismiss();
    } catch {
      if (active.current === token) {
        setDraft(message);
        setNotice('Nie udało się połączyć z asystentem. Spróbuj ponownie.');
      }
    } finally {
      sending.current = false;
      if (active.current === token) setConnecting(false);
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={history} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => { if (messages.length) history.current?.scrollToEnd({ animated: false }); }}>
          <Text style={styles.caption}>GDAŃSK NA DZIŚ</Text>
          <Heading>Co chcesz dziś zrobić?</Heading>
          <Text style={styles.body}>{webChat ? 'Napisz, gdzie jesteś i na co masz ochotę.' : 'Napisz, gdzie jesteś i na co masz ochotę. Zobaczysz przykładową odpowiedź.'}</Text>
          {!messages.length && <Button label="Co jest dziś za darmo?" secondary disabled={connecting} onPress={() => send('Co jest dziś za darmo?')} />}
          {webChat && !messages.length && <Button label="Gdzie mogę pójść na spacer?" secondary disabled={connecting} onPress={() => send('Gdzie mogę pójść na spacer?')} />}
          {messages.map((message, index) => (
            <View key={index} style={chat.exchange}>
              <Text accessibilityLiveRegion={message.role === 'agent' ? 'polite' : undefined}
                style={[styles.body, message.role === 'user' && chat.message]}>{message.role === 'user' ? 'Ty' : 'Asystent'}: {message.text}</Text>
              {message.cards?.map((card, step) => (
                <View key={card.title + step} style={chat.exchange}>
                  {message.cards && message.cards.length > 1 && <Text style={styles.caption}>Krok {step + 1}</Text>}
                  <EventCard event={card} recommendation />
                </View>
              ))}
              {!webChat && <>
                <Text accessibilityLiveRegion="polite" style={styles.body}>Asystent: tak będzie wyglądać propozycja wydarzenia.</Text>
                <EventCard event={examples[0]} />
              </>}
            </View>
          ))}
          {(connecting || notice) && <Text accessibilityLiveRegion="polite" style={styles.body}>{connecting ? 'Łączenie z asystentem…' : notice}</Text>}
        </ScrollView>
        <View style={chat.composer}>
          <Text style={chat.inputLabel}>Twoja wiadomość</Text>
          <TextInput accessibilityLabel="Twoja wiadomość" placeholder="Napisz wiadomość" placeholderTextColor={color.muted}
            style={chat.input} value={draft} onChangeText={setDraft} maxLength={500}
            returnKeyType="send" onSubmitEditing={() => send(draft)} />
          <View style={chat.actions}>
            {!webChat && <View style={chat.action}><Button label="Mów" secondary onPress={() => Alert.alert('Rozmowa głosowa', 'Połączenie z ElevenLabs będzie dostępne po integracji.')} /></View>}
            <View style={chat.action}><Button label="Wyślij" disabled={connecting || !draft.trim()} onPress={() => send(draft)} /></View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const chat = StyleSheet.create({
  exchange: { gap: 12 },
  message: { alignSelf: 'flex-end', backgroundColor: '#DDEFE8', borderRadius: 16, padding: 12 },
  composer: { gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderColor: color.line, backgroundColor: '#FFFFFF' },
  inputLabel: { color: color.ink, fontSize: 16, fontWeight: '700' },
  input: { minHeight: 52, borderWidth: 1, borderColor: color.line, borderRadius: 12, paddingHorizontal: 12, color: color.ink, fontSize: 18 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
});
