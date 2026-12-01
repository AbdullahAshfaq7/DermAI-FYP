import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Composer } from '@/components/chat';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Avatar, Button, Txt, shadow } from '@/components/ui/kit';
import { LogoMark } from '@/components/visual';
import { CONCERNS } from '@/data/seed';
import type { Message } from '@/data/types';
import { aiSuggestions } from '@/lib/ai';
import { rankedConcerns } from '@/lib/analysis';
import { dayMonth, firstName, time } from '@/lib/format';
import { doctorById, slotLabel } from '@/lib/selectors';
import { alertError, attempt } from '@/lib/useSubmit';
import { useActions, useApp } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

/**
 * Ask DermAI as a floating assistant: a draggable button above the patient dock that opens a floating chat card
 * over whatever screen is showing. The card is an RN Modal, so `open()` also works from stack screens and modals.
 */

const INTRO_KEY = 'dermai.assistant.introSeen';
const FAB = 58;

type Ctx = { open: (q?: string) => void; visible: boolean; unread: boolean };
const AssistantContext = createContext<Ctx>({
  open: () => {},
  visible: false,
  unread: false,
});

export function useAssistant() {
  return useContext(AssistantContext);
}

export function AssistantProvider({ children }: { children: ReactNode }) {
  const state = useApp();
  const aiCount = state.aiChat.filter((m) => m.from === 'ai').length;
  const [visible, setVisible] = useState(false);
  // Kept mounted for the close animation.
  const [leaving, setLeaving] = useState(false);
  const [question, setQuestion] = useState<string | null>(null);
  // Replies already seen: history from before this launch doesn't count as new.
  const [seen, setSeen] = useState(aiCount);

  const open = useCallback(
    (q?: string) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setQuestion(q ?? null);
      setSeen(aiCount);
      setVisible(true);
      void AsyncStorage.setItem(INTRO_KEY, '1');
    },
    [aiCount],
  );
  const close = useCallback(() => {
    setSeen(aiCount);
    setVisible(false);
    setLeaving(true);
    setTimeout(() => setLeaving(false), 200);
  }, [aiCount]);
  const value = useMemo(() => ({ open, visible, unread: !visible && aiCount > seen }), [open, visible, aiCount, seen]);

  return (
    <AssistantContext.Provider value={value}>
      {children}
      {state.session?.role === 'patient' ? <AssistantPanel visible={visible} mounted={visible || leaving} onClose={close} question={question} onAsked={() => setQuestion(null)} /> : null}
    </AssistantContext.Provider>
  );
}

/* ───────────────────────────── Floating button ───────────────────────────── */

/** The floating button for patient tabs. Drag it to either side; it snaps to the nearest edge. */
export function AssistantFab() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { open, visible, unread } = useAssistant();
  const [intro, setIntro] = useState(false);
  const [side, setSide] = useState<'left' | 'right'>('right');

  const margin = 16;
  const dockTop = Math.max(insets.bottom, 10) + 4 + 64;
  const restBottom = dockTop + 14;
  const maxUp = height - insets.top - 140 - restBottom;

  // Offsets from the resting spot (bottom right, above the dock).
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const lift = useSharedValue(1);
  const pulse = useSharedValue(0);
  const shown = useSharedValue(1);

  useEffect(() => {
    AsyncStorage.getItem(INTRO_KEY)
      .then((v) => {
        if (v) return;
        setIntro(true);
        pulse.set(withRepeat(withTiming(1, { duration: 1600 }), -1, false));
      })
      .catch(() => {});
  }, [pulse]);

  useEffect(() => {
    if (!intro) return;
    const t = setTimeout(() => setIntro(false), 7000);
    return () => clearTimeout(t);
  }, [intro]);

  useEffect(() => {
    // The button hands over to the chat card while it is open.
    shown.set(withSpring(visible ? 0 : 1, { damping: 18, stiffness: 220 }));
  }, [visible, shown]);

  const press = () => {
    setIntro(false);
    pulse.set(0);
    open();
  };

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 6,
    onActivate: () => {
      startX.set(tx.get());
      startY.set(ty.get());
      lift.set(withSpring(1.08));
      setIntro(false);
    },
    onUpdate: (e) => {
      tx.set(startX.get() + e.translationX);
      ty.set(Math.min(0, Math.max(-maxUp, startY.get() + e.translationY)));
    },
    onDeactivate: (e) => {
      const leftSpot = -(width - FAB - margin * 2);
      const goLeft = tx.get() + e.velocityX * 0.12 < leftSpot / 2;
      tx.set(withSpring(goLeft ? leftSpot : 0, { damping: 16, stiffness: 180 }));
      lift.set(withSpring(1));
      setSide(goLeft ? 'left' : 'right');
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    },
  });

  const wrap = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: lift.value * (0.4 + 0.6 * shown.value) }],
    opacity: shown.value,
  }));
  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.7 }],
    opacity: pulse.value === 0 ? 0 : 0.45 * (1 - pulse.value),
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        pointerEvents={visible ? 'none' : 'box-none'}
        style={[
          {
            position: 'absolute',
            right: margin,
            bottom: restBottom,
            width: FAB,
            height: FAB,
          },
          wrap,
        ]}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: FAB / 2, backgroundColor: colors.brand }, ring]} />
        {intro && !visible ? (
          <Animated.View
            entering={FadeIn.delay(600).duration(300)}
            exiting={FadeOut.duration(200)}
            style={[
              {
                position: 'absolute',
                top: 8,
                [side === 'right' ? 'right' : 'left']: FAB + 12,
                backgroundColor: colors.surface,
                borderRadius: 16,
                paddingHorizontal: 14,
                paddingVertical: 9,
                width: 196,
              },
              shadow(colors, true),
            ]}>
            <Pressable onPress={press} accessibilityRole="button">
              <Txt variant="smallStrong">Ask DermAI</Txt>
              <Txt variant="caption" color="secondary">
                Questions about your scan or routine
              </Txt>
            </Pressable>
            <View
              style={{
                position: 'absolute',
                top: 16,
                [side === 'right' ? 'right' : 'left']: -5,
                width: 12,
                height: 12,
                backgroundColor: colors.surface,
                transform: [{ rotate: '45deg' }],
              }}
            />
          </Animated.View>
        ) : null}
        <Pressable
          onPress={press}
          accessibilityRole="button"
          accessibilityLabel={unread ? 'Ask DermAI, new reply' : 'Ask DermAI'}
          accessibilityHint="Opens the skin assistant chat"
          style={({ pressed }) => [
            {
              width: FAB,
              height: FAB,
              borderRadius: FAB / 2,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            },
            { boxShadow: `0 12px 24px -8px ${colors.brand}` } as object,
          ]}>
          <LinearGradient
            colors={[colors.brand, colors.brandAlt]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: FAB / 2,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: 'rgba(255,255,255,0.55)',
            }}>
            <Icon name="auto-awesome" size={26} color="#FFFFFF" />
          </LinearGradient>
          {unread ? (
            <View
              style={{
                position: 'absolute',
                top: 1,
                right: 1,
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: colors.actIcon,
                borderWidth: 2.5,
                borderColor: colors.bg,
              }}
            />
          ) : null}
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

/* ───────────────────────────── Chat card ───────────────────────────── */

function AssistantPanel({ visible, mounted, onClose, question, onAsked }: { visible: boolean; mounted: boolean; onClose: () => void; question: string | null; onAsked: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const state = useApp();
  const { askAi, clearAi } = useActions();
  const p = useSharedValue(0);
  const drag = useSharedValue(0);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

  const chat = state.aiChat;
  const scan = state.scans[0];
  const waiting = chat.length > 0 && chat[chat.length - 1].from === 'patient' && !!chat[chat.length - 1].pending;

  useEffect(() => {
    if (visible) {
      drag.set(0);
      p.set(withSpring(1, { damping: 22, stiffness: 240, mass: 0.9 }));
    } else {
      p.set(withTiming(0, { duration: 180 }));
    }
  }, [visible, p, drag]);

  const ask = useCallback(
    (q: string) => {
      const r = askAi(q);
      r.catch((e) => alertError(e, "DermAI couldn't answer"));
      return r;
    },
    [askAi],
  );

  useEffect(() => {
    if (visible && question) {
      onAsked();
      void ask(question);
    }
  }, [visible, question, ask, onAsked]);

  /** Leave the chat for another screen. */
  const go = (to: () => void) => {
    onClose();
    setTimeout(to, 200);
  };

  // Swipe the header down to close.
  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetY: 8,
    failOffsetX: [-20, 20],
    onUpdate: (e) => {
      drag.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      if (e.translationY > 120 || e.velocityY > 900) onClose();
      else drag.set(withSpring(0, { damping: 18 }));
    },
  });

  const sheet = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 60 + drag.value }, { scale: 0.9 + 0.1 * p.value }],
  }));
  const backdrop = useAnimatedStyle(() => ({ opacity: p.value }));

  const asked = new Set(chat.filter((m) => m.from === 'patient').map((m) => m.text));
  const followUps = [...aiSuggestions(scan), 'Build me a night routine', 'Which sunscreen suits my skin?'].filter((q) => !asked.has(q)).slice(0, 4);

  return (
    <Modal transparent visible={mounted} animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, backdrop]}>
          <BlurView intensity={18} tint="dark" style={StyleSheet.absoluteFill} />
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,16,32,0.38)' }]} onPress={onClose} accessibilityLabel="Close chat" />
        </Animated.View>

        <KeyboardAvoidingView
          pointerEvents="box-none"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{
            flex: 1,
            paddingTop: insets.top + space.md,
            paddingBottom: insets.bottom + space.sm,
            paddingHorizontal: 10,
          }}>
          <Animated.View
            accessibilityViewIsModal
            style={[
              {
                flex: 1,
                borderRadius: 30,
                overflow: 'hidden',
                backgroundColor: colors.bg,
                transformOrigin: 'bottom right',
              },
              { boxShadow: '0 24px 60px -12px rgba(8,16,32,0.55)' } as object,
              sheet,
            ]}>
            {/* Header */}
            <GestureDetector gesture={pan}>
              <View>
                <LinearGradient
                  colors={[colors.brand, colors.brandAlt]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    paddingHorizontal: space.lg,
                    paddingTop: space.sm,
                    paddingBottom: space.lg,
                  }}>
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      right: -50,
                      top: -70,
                      width: 190,
                      height: 190,
                      borderRadius: 95,
                      backgroundColor: 'rgba(255,255,255,0.10)',
                    }}
                  />
                  <View
                    style={{
                      alignSelf: 'center',
                      width: 40,
                      height: 5,
                      borderRadius: 3,
                      backgroundColor: 'rgba(255,255,255,0.45)',
                      marginBottom: space.md,
                    }}
                  />
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: space.md,
                    }}>
                    <BotAvatar size={46} />
                    <View style={{ flex: 1 }}>
                      <Txt variant="heading" style={{ color: '#FFFFFF', fontSize: 19 }}>
                        DermAI
                      </Txt>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}>
                        <View
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 4,
                            backgroundColor: '#7CF0B4',
                          }}
                        />
                        <Txt variant="caption" style={{ color: 'rgba(255,255,255,0.9)' }} numberOfLines={1}>
                          {scan ? `Skin assistant · knows your ${dayMonth(scan.date)} scan` : 'Skin assistant · online'}
                        </Txt>
                      </View>
                    </View>
                    {chat.length ? (
                      <HeaderButton
                        icon="add-comment"
                        label="New chat"
                        onPress={() =>
                          Alert.alert('Start a new chat?', 'This clears the conversation.', [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'New chat',
                              style: 'destructive',
                              onPress: () => attempt(clearAi(), "Couldn't clear the chat"),
                            },
                          ])
                        }
                      />
                    ) : null}
                    <HeaderButton icon="keyboard-arrow-down" label="Close chat" onPress={onClose} />
                  </View>
                </LinearGradient>
              </View>
            </GestureDetector>

            {/* Messages */}
            <ScrollView
              ref={list}
              style={{ flex: 1 }}
              contentContainerStyle={{
                padding: space.lg,
                gap: space.sm,
                flexGrow: 1,
              }}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}>
              {chat.length === 0 ? (
                <Welcome
                  name={firstName(state.session?.name ?? '')}
                  onAsk={ask}
                  onReport={
                    scan
                      ? () =>
                          go(() =>
                            router.push({
                              pathname: '/scan/results/[id]',
                              params: { id: scan.id },
                            }),
                          )
                      : undefined
                  }
                />
              ) : (
                chat.map((m, i) => (
                  <MessageRow
                    key={m.id}
                    msg={m}
                    first={i === 0 || chat[i - 1].from !== m.from}
                    last={i === chat.length - 1 || chat[i + 1].from !== m.from}
                    scanDate={scan ? dayMonth(scan.date) : null}
                    go={go}
                  />
                ))
              )}
              {waiting ? <TypingRow /> : null}
            </ScrollView>

            {/* Composer */}
            <View
              style={{
                paddingHorizontal: space.md,
                paddingTop: space.xs,
                paddingBottom: space.md,
                gap: space.sm,
              }}>
              {chat.length && !waiting && followUps.length ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{
                    gap: space.sm,
                    paddingHorizontal: 2,
                  }}>
                  {followUps.map((q) => (
                    <Pressable
                      key={q}
                      onPress={() => void ask(q)}
                      accessibilityRole="button"
                      style={({ pressed }) => ({
                        borderRadius: 99,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        opacity: pressed ? 0.7 : 1,
                      })}>
                      <Txt variant="small" color="brand">
                        {q}
                      </Txt>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
              <Composer placeholder="Ask about your skin…" onSend={ask} />
              <Txt variant="caption" color="muted" align="center" style={{ fontSize: 11 }}>
                DermAI gives guidance, not a diagnosis.
              </Txt>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

function HeaderButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: pressed ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
      })}>
      <Icon name={icon} size={22} color="#FFFFFF" />
    </Pressable>
  );
}

function BotAvatar({ size }: { size: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: size > 30 ? 2 : 1,
        borderColor: size > 30 ? 'rgba(255,255,255,0.6)' : colors.border,
      }}>
      <LogoMark size={size * 0.66} />
    </View>
  );
}

/* ───────────────────────────── Empty state ───────────────────────────── */

const STARTER_ICONS: IconName[] = ['insights', 'auto-awesome', 'science'];

function Welcome({ name, onAsk, onReport }: { name: string; onAsk: (q: string) => void; onReport?: () => void }) {
  const { colors } = useTheme();
  const state = useApp();
  const scan = state.scans[0];
  const top = scan ? rankedConcerns(scan)[0] : null;
  const starters = [
    ...aiSuggestions(scan).map((q, i) => ({
      q,
      icon: STARTER_ICONS[i] ?? 'chat-bubble-outline',
    })),
    { q: 'Build me a night routine', icon: 'nightlight' as IconName },
    { q: 'Which sunscreen suits my skin?', icon: 'wb-sunny' as IconName },
  ];
  return (
    <Animated.View entering={FadeInDown.duration(320)} style={{ gap: space.lg }}>
      <View style={{ gap: 4, paddingTop: space.xs }}>
        <Txt variant="title">{name ? `Hi ${name},` : 'Hi there,'}</Txt>
        <Txt variant="body" color="secondary">
          Ask me about your skin, an ingredient or your routine. I use your latest scan and skin profile.
        </Txt>
      </View>

      {scan && top ? (
        <Pressable
          onPress={onReport}
          accessibilityRole="button"
          accessibilityLabel={`Latest scan ${dayMonth(scan.date)}, score ${scan.score}. Open report`}
          style={({ pressed }) => [
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              backgroundColor: colors.surface,
              borderRadius: radius.card,
              padding: space.md,
              opacity: pressed ? 0.85 : 1,
            },
            shadow(colors),
          ]}>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: colors.brandWash,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Txt variant="number" color="brandDeep" style={{ fontSize: 19 }}>
              {scan.score}
            </Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="caption" color="muted">
              Latest scan · {dayMonth(scan.date)}
            </Txt>
            <Txt variant="smallStrong">
              Focus: {CONCERNS[top].label} ({scan.concerns[top].level.toLowerCase()})
            </Txt>
          </View>
          <Icon name="chevron-right" size={20} color={colors.textMuted} />
        </Pressable>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Txt variant="caption" color="muted" style={{ letterSpacing: 1 }}>
          TRY ASKING
        </Txt>
        <View
          style={[
            {
              backgroundColor: colors.surface,
              borderRadius: radius.card,
              paddingHorizontal: space.md,
            },
            shadow(colors),
          ]}>
          {starters.map((s, i) => (
            <Pressable
              key={s.q}
              onPress={() => onAsk(s.q)}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.md,
                paddingVertical: space.md,
                borderBottomWidth: i === starters.length - 1 ? 0 : 1,
                borderBottomColor: colors.hairline,
                opacity: pressed ? 0.6 : 1,
              })}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: colors.brandWash,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Icon name={s.icon} size={17} color={colors.brand} />
              </View>
              <Txt variant="body" style={{ flex: 1 }}>
                {s.q}
              </Txt>
              <Icon name="north-east" size={16} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      </View>
    </Animated.View>
  );
}

/* ───────────────────────────── Messages ───────────────────────────── */

function MessageRow({ msg, first, last, scanDate, go }: { msg: Message; first: boolean; last: boolean; scanDate: string | null; go: (to: () => void) => void }) {
  const { colors } = useTheme();
  const mine = msg.from === 'patient';
  const r = 20;
  const corners = mine
    ? {
        borderTopRightRadius: first ? r : 8,
        borderBottomRightRadius: last ? 6 : 8,
      }
    : {
        borderTopLeftRadius: first ? r : 8,
        borderBottomLeftRadius: last ? 6 : 8,
      };
  const body = (
    <Txt variant="body" style={{ color: mine ? '#FFFFFF' : colors.textPrimary }}>
      {msg.text}
    </Txt>
  );
  return (
    <Animated.View entering={FadeInDown.duration(240)} style={{ gap: space.xs, marginTop: first ? space.sm : 0 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: space.sm,
          justifyContent: mine ? 'flex-end' : 'flex-start',
        }}>
        {mine ? null : <View style={{ width: 28 }}>{last ? <BotAvatar size={28} /> : null}</View>}
        {mine ? (
          <LinearGradient
            colors={[colors.brand, colors.brandAlt]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              {
                maxWidth: '80%',
                borderRadius: r,
                paddingHorizontal: 14,
                paddingVertical: 10,
                opacity: msg.pending ? 0.75 : 1,
              },
              corners,
            ]}>
            {body}
          </LinearGradient>
        ) : (
          <View
            style={[
              {
                maxWidth: '80%',
                backgroundColor: colors.surface,
                borderRadius: r,
                paddingHorizontal: 14,
                paddingVertical: 10,
              },
              corners,
              shadow(colors),
            ]}>
            {body}
          </View>
        )}
      </View>
      {msg.referral ? (
        <View style={{ paddingLeft: 36 }}>
          <Referral suggest={msg.suggest ?? null} scanDate={scanDate} go={go} />
        </View>
      ) : null}
      {last ? (
        <Txt
          variant="caption"
          color="muted"
          style={{
            fontSize: 11,
            alignSelf: mine ? 'flex-end' : 'flex-start',
            marginLeft: mine ? 0 : 36,
          }}>
          {msg.pending ? 'Sending…' : mine ? time(msg.at) : `DermAI · ${time(msg.at)}`}
        </Txt>
      ) : null}
    </Animated.View>
  );
}

/** A red-flag reply ends with a real open slot (E2), or a way to find one. */
function Referral({ suggest, scanDate, go }: { suggest: Message['suggest'] | null; scanDate: string | null; go: (to: () => void) => void }) {
  const { colors } = useTheme();
  const state = useApp();
  const doc = suggest ? doctorById(state, suggest.doctorId) : undefined;
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        maxWidth: '92%',
        backgroundColor: colors.clinicianWash,
        borderRadius: radius.card,
        padding: space.md,
        gap: space.sm,
      }}>
      {suggest ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.sm,
            }}>
            <Avatar name={suggest.doctorName} size={30} tone={doc?.tone ?? 3} uri={doc?.photoUrl} />
            <View style={{ flex: 1 }}>
              <Txt variant="smallStrong">{suggest.doctorName}</Txt>
              <Txt variant="caption" color="secondary">
                Free{' '}
                {slotLabel(suggest.start)
                  .replace(/^Today/, 'today')
                  .replace(/^Tomorrow/, 'tomorrow')}
                , {suggest.service}
              </Txt>
            </View>
          </View>
          <Button
            label="Book this slot"
            variant="clinician"
            compact
            onPress={() =>
              go(() =>
                router.push({
                  pathname: '/book/[id]',
                  params: {
                    id: suggest.doctorId,
                    service: suggest.service,
                    start: suggest.start,
                  },
                }),
              )
            }
          />
        </>
      ) : (
        <>
          <Txt variant="smallStrong" color="clinician">
            {scanDate ? `Send your ${scanDate} scan to a dermatologist?` : 'Talk to a dermatologist about this?'}
          </Txt>
          <Button label="Find a dermatologist" variant="clinician" compact onPress={() => go(() => router.push({ pathname: '/doctors', params: { share: '1' } }))} />
        </>
      )}
    </View>
  );
}

function Dot({ delay }: { delay: number }) {
  const { colors } = useTheme();
  const v = useSharedValue(0);
  useEffect(() => {
    v.set(withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0, { duration: 320 })), -1)));
  }, [v, delay]);
  const st = useAnimatedStyle(() => ({
    transform: [{ translateY: -4 * v.value }],
    opacity: 0.35 + 0.65 * v.value,
  }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.brand }, st]} />;
}

function TypingRow() {
  const { colors } = useTheme();
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      accessibilityLabel="DermAI is typing"
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: space.sm,
        marginTop: space.sm,
      }}>
      <BotAvatar size={28} />
      <View
        style={[
          {
            flexDirection: 'row',
            gap: 5,
            backgroundColor: colors.surface,
            borderRadius: 20,
            borderBottomLeftRadius: 6,
            paddingHorizontal: 16,
            paddingVertical: 15,
          },
          shadow(colors),
        ]}>
        <Dot delay={0} />
        <Dot delay={140} />
        <Dot delay={280} />
      </View>
    </Animated.View>
  );
}
