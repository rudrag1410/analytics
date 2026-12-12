'use client';

import {
  Alert,
  Button,
  CloseButton,
  Dialog,
  Field,
  Input,
  Portal,
  SegmentGroup,
  Stack,
  Text,
} from '@chakra-ui/react';
import { FREE_HABIT_LIMIT } from '@habitloop/contracts';
import { Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { track } from '@/lib/analytics/react';
import { CtaLink } from '@/components/CtaLink';
import { ApiError } from '@/lib/api';
import { useCreateHabit } from './queries';

export function NewHabitDialog() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly'>('daily');
  const create = useCreateHabit();

  const error = create.error instanceof ApiError ? create.error : null;
  const limited = error?.code === 'HABIT_LIMIT_REACHED';
  useEffect(() => {
    // The server already tracked habit_limit_reached; this is the prompt being seen.
    if (limited) track('upgrade_prompt_viewed', { reason: 'habit_limit', plan_current: 'free' });
  }, [limited]);

  const reset = () => {
    setName('');
    setFrequency('daily');
    create.reset();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      { name: name.trim(), frequency, created_in: 'dashboard' },
      {
        onSuccess: () => {
          setOpen(false);
          reset();
        },
      },
    );
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => {
        setOpen(e.open);
        if (!e.open) reset();
      }}
    >
      <Dialog.Trigger asChild>
        <Button colorPalette="brand">
          <Plus size={18} /> New habit
        </Button>
      </Dialog.Trigger>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            {limited ? (
              // Shown after the server rejects the 4th habit (habit_limit_reached, server-side).
              <>
                <Dialog.Header>
                  <Dialog.Title>You have used all {FREE_HABIT_LIMIT} free habits</Dialog.Title>
                </Dialog.Header>
                <Dialog.Body>
                  <Text color="fg.muted">
                    Upgrade to Pro for unlimited habits, insights and CSV export. Or archive a habit
                    to make room.
                  </Text>
                </Dialog.Body>
                <Dialog.Footer>
                  <Dialog.ActionTrigger asChild>
                    <Button variant="ghost">Not now</Button>
                  </Dialog.ActionTrigger>
                  <CtaLink
                    href="/upgrade?trigger=habit_limit"
                    ctaId="habit_limit_upgrade"
                    location="upgrade_modal"
                    colorPalette="brand"
                  >
                    Upgrade for free
                  </CtaLink>
                </Dialog.Footer>
              </>
            ) : (
              <form onSubmit={onSubmit}>
                <Dialog.Header>
                  <Dialog.Title>New habit</Dialog.Title>
                </Dialog.Header>
                <Dialog.Body>
                  <Stack gap="5">
                    {error && (
                      <Alert.Root status="error">
                        <Alert.Indicator />
                        <Alert.Title>{error.message}</Alert.Title>
                      </Alert.Root>
                    )}
                    <Field.Root required>
                      <Field.Label>Habit</Field.Label>
                      <Input
                        name="habit"
                        placeholder="e.g. Meditate 5 minutes"
                        value={name}
                        maxLength={80}
                        onChange={(e) => setName(e.target.value)}
                        autoFocus
                      />
                    </Field.Root>
                    <SegmentGroup.Root
                      alignSelf="start"
                      value={frequency}
                      onValueChange={(e) => setFrequency(e.value as 'daily' | 'weekly')}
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
                </Dialog.Body>
                <Dialog.Footer>
                  <Dialog.ActionTrigger asChild>
                    <Button variant="ghost">Cancel</Button>
                  </Dialog.ActionTrigger>
                  <Button
                    type="submit"
                    colorPalette="brand"
                    disabled={!name.trim()}
                    loading={create.isPending}
                  >
                    Create habit
                  </Button>
                </Dialog.Footer>
              </form>
            )}
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
