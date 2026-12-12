'use client';

import {
  Alert,
  Box,
  Button,
  Field,
  Heading,
  HStack,
  Input,
  Progress,
  RadioCard,
  SegmentGroup,
  Stack,
  Tag,
  Text,
  Wrap,
} from '@chakra-ui/react';
import { useMutation } from '@tanstack/react-query';
import type { Goal } from '@habitloop/contracts';
import { BellRing, BookOpen, Flower2, HeartPulse, Sparkles, Target } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { PageLoader } from '@/components/PageLoader';
import { useMe, useSetMe } from '@/features/auth/queries';
import { track, useIdentify } from '@/lib/analytics/react';
import { api, ApiError, browserTimezone } from '@/lib/api';
import { GOALS, STEPS, SUGGESTIONS } from './steps';

const GOAL_ICONS: Record<Goal, ReactNode> = {
  health: <HeartPulse size={20} />,
  productivity: <Target size={20} />,
  learning: <BookOpen size={20} />,
  mindfulness: <Flower2 size={20} />,
  other: <Sparkles size={20} />,
};

interface WizardState {
  step: 1 | 2 | 3;
  goal: Goal | null;
  habitName: string;
  frequency: 'daily' | 'weekly';
  habitId: string | null;
  reminder: string;
}

const STORAGE_KEY = 'hl_onboarding';
const initial: WizardState = {
  step: 1,
  goal: null,
  habitName: '',
  frequency: 'daily',
  habitId: null,
  reminder: '08:00',
};

/** Survives a reload mid-onboarding (the habit may already exist). */
function usePersistentProgress() {
  const [state, setState] = useState<WizardState>(initial);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) setState({ ...initial, ...(JSON.parse(saved) as Partial<WizardState>) });
    } catch {
      // ignore unreadable storage
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, loaded]);
  return [state, setState, loaded] as const;
}

export function OnboardingWizard() {
  const router = useRouter();
  const me = useMe();
  const setMe = useSetMe();
  const [p, setP, loaded] = usePersistentProgress();
  const update = (patch: Partial<WizardState>) => setP((s) => ({ ...s, ...patch }));
  useIdentify(me.data);

  // onboarding_step_viewed when a step renders; onboarding_step_completed when the user moves on.
  const visible = loaded && !!me.data && !me.data.onboarded;
  const viewed = useRef<{ step: number; at: number } | null>(null);
  useEffect(() => {
    if (!visible || viewed.current?.step === p.step) return;
    viewed.current = { step: p.step, at: Date.now() };
    track('onboarding_step_viewed', { step: p.step, step_name: STEPS[p.step - 1]!.name });
  }, [visible, p.step]);
  const completeStep = (step: 1 | 2 | 3, skipped?: boolean) => {
    const at = viewed.current?.step === step ? viewed.current.at : Date.now();
    track('onboarding_step_completed', {
      step,
      step_name: STEPS[step - 1]!.name,
      duration_ms: Math.max(0, Date.now() - at),
      ...(skipped && { skipped: true }),
    });
  };

  useEffect(() => {
    if (me.data?.onboarded) router.replace('/dashboard');
    if (me.error instanceof ApiError && me.error.status === 401)
      router.replace('/login?next=/onboarding');
  }, [me.data, me.error, router]);

  const saveHabit = useMutation({
    mutationFn: async () => {
      const body = { name: p.habitName.trim(), frequency: p.frequency };
      if (p.habitId) return api.updateHabit(p.habitId, body);
      return api.createHabit({ ...body, created_in: 'onboarding' });
    },
    onSuccess: (habit) => {
      completeStep(2);
      update({ habitId: habit.id, step: 3 });
    },
  });

  const finish = useMutation({
    mutationFn: async (reminder: string | null) => {
      if (reminder && p.habitId) await api.updateHabit(p.habitId, { reminder_at: reminder });
      return api.completeOnboarding({ goal: p.goal ?? 'other', timezone: browserTimezone() });
    },
    onSuccess: (user, reminder) => {
      // onboarding_completed is tracked by the API.
      completeStep(3, reminder === null);
      sessionStorage.removeItem(STORAGE_KEY);
      setMe(user);
      router.replace('/dashboard');
    },
  });

  if (!loaded || me.isPending || me.data?.onboarded) {
    return <PageLoader minH="xs" />;
  }

  const current = STEPS[p.step - 1]!;
  const error = (saveHabit.error ?? finish.error) as ApiError | null;

  return (
    <Stack gap="8">
      <Stack gap="2">
        <Text color="fg.muted" fontSize="sm" fontWeight="medium">
          Step {p.step} of {STEPS.length}
        </Text>
        <Progress.Root
          value={(p.step / STEPS.length) * 100}
          colorPalette="brand"
          size="sm"
          borderRadius="full"
        >
          <Progress.Track>
            <Progress.Range />
          </Progress.Track>
        </Progress.Root>
        <Heading as="h1" size="2xl" pt="4" letterSpacing="-0.03em">
          {current.title}
        </Heading>
      </Stack>

      {error && (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{error.message}</Alert.Title>
        </Alert.Root>
      )}

      {p.step === 1 && (
        <Stack gap="6">
          <RadioCard.Root
            value={p.goal}
            onValueChange={(e) => update({ goal: e.value as Goal })}
            colorPalette="brand"
            orientation="horizontal"
            align="start"
          >
            <RadioCard.Label srOnly>Your goal</RadioCard.Label>
            <Stack gap="3">
              {GOALS.map((g) => (
                <RadioCard.Item key={g.value} value={g.value}>
                  <RadioCard.ItemHiddenInput />
                  <RadioCard.ItemControl>
                    <Box color="brand.fg">{GOAL_ICONS[g.value]}</Box>
                    <RadioCard.ItemContent>
                      <RadioCard.ItemText>{g.label}</RadioCard.ItemText>
                      <RadioCard.ItemDescription>{g.description}</RadioCard.ItemDescription>
                    </RadioCard.ItemContent>
                    <RadioCard.ItemIndicator />
                  </RadioCard.ItemControl>
                </RadioCard.Item>
              ))}
            </Stack>
          </RadioCard.Root>
          <Button
            colorPalette="brand"
            size="lg"
            w="full"
            disabled={!p.goal}
            onClick={() => {
              completeStep(1);
              update({ step: 2 });
            }}
          >
            Continue
          </Button>
        </Stack>
      )}

      {p.step === 2 && (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            saveHabit.mutate();
          }}
        >
          <Stack gap="6">
            <Field.Root required>
              <Field.Label>Habit</Field.Label>
              <Input
                name="habit"
                size="lg"
                placeholder="e.g. Read 10 pages"
                value={p.habitName}
                maxLength={80}
                onChange={(e) => update({ habitName: e.target.value })}
                autoFocus
              />
              <Field.HelperText>Small enough that you could do it today.</Field.HelperText>
            </Field.Root>
            <Stack gap="2">
              <Text fontSize="sm" color="fg.muted">
                Ideas
              </Text>
              <Wrap gap="2">
                {SUGGESTIONS[p.goal ?? 'other'].map((s) => (
                  <Tag.Root key={s} asChild size="lg" variant="outline" cursor="pointer">
                    <button type="button" onClick={() => update({ habitName: s })}>
                      <Tag.Label>{s}</Tag.Label>
                    </button>
                  </Tag.Root>
                ))}
              </Wrap>
            </Stack>
            <Stack gap="2">
              <Text fontSize="sm" fontWeight="medium">
                How often?
              </Text>
              <SegmentGroup.Root
                alignSelf="start"
                value={p.frequency}
                onValueChange={(e) => update({ frequency: e.value as WizardState['frequency'] })}
              >
                <SegmentGroup.Indicator />
                <SegmentGroup.Items
                  items={[
                    { value: 'daily', label: 'Every day' },
                    { value: 'weekly', label: 'Once a week' },
                  ]}
                />
              </SegmentGroup.Root>
            </Stack>
            <HStack justify="space-between">
              <Button variant="ghost" onClick={() => update({ step: 1 })}>
                Back
              </Button>
              <Button
                type="submit"
                colorPalette="brand"
                size="lg"
                disabled={!p.habitName.trim()}
                loading={saveHabit.isPending}
              >
                Continue
              </Button>
            </HStack>
          </Stack>
        </form>
      )}

      {p.step === 3 && (
        <Stack gap="6">
          <HStack gap="4" bg="brand.subtle" borderRadius="xl" p="4" align="start">
            <Box color="brand.fg" pt="1">
              <BellRing size={22} />
            </Box>
            <Text>
              We will email you a nudge at this time each day, plus a heads-up in the evening if a
              streak is at risk. You can change it later.
            </Text>
          </HStack>
          <Field.Root>
            <Field.Label>Reminder time</Field.Label>
            <Input
              name="reminder"
              type="time"
              size="lg"
              value={p.reminder}
              onChange={(e) => update({ reminder: e.target.value })}
              maxW="48"
            />
          </Field.Root>
          <HStack justify="space-between">
            <Button variant="ghost" onClick={() => finish.mutate(null)} disabled={finish.isPending}>
              Skip for now
            </Button>
            <Button
              colorPalette="brand"
              size="lg"
              disabled={!p.reminder}
              loading={finish.isPending}
              onClick={() => finish.mutate(p.reminder)}
            >
              Finish
            </Button>
          </HStack>
        </Stack>
      )}
    </Stack>
  );
}
