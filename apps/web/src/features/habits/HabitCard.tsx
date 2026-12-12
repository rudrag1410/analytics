'use client';

import {
  Badge,
  Box,
  Button,
  Card,
  HStack,
  IconButton,
  Menu,
  Portal,
  Stack,
  Text,
} from '@chakra-ui/react';
import type { HabitResponse } from '@habitloop/contracts';
import { Archive, Check, Flame, MoreHorizontal, Undo2 } from 'lucide-react';
import { toaster } from '@/components/ui/toaster';
import { ApiError } from '@/lib/api';
import { useArchiveHabit, useCheckIn, useUndoCheckIn } from './queries';

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

export function HabitCard({ habit }: { habit: HabitResponse }) {
  const checkIn = useCheckIn();
  const undo = useUndoCheckIn();
  const archive = useArchiveHabit();
  const unit = habit.frequency === 'daily' ? 'day' : 'week';
  const done = habit.done_for_period;

  const onCheckIn = () =>
    checkIn.mutate(habit.id, {
      onSuccess: (res) => {
        if (res.milestone) {
          toaster.create({
            type: 'success',
            title: `${plural(res.milestone, unit)} streak!`,
            description: `"${habit.name}" just hit a milestone. Keep it going.`,
          });
        }
      },
      onError: (e) =>
        toaster.create({
          type: 'error',
          title: e instanceof ApiError ? e.message : 'Check-in failed',
        }),
    });

  const onArchive = () =>
    archive.mutate(habit.id, {
      onSuccess: () => toaster.create({ type: 'info', title: `Archived "${habit.name}"` }),
    });

  return (
    <Card.Root
      variant="outline"
      borderRadius="2xl"
      bg={done ? 'brand.subtle' : 'bg'}
      borderColor={done ? 'brand.emphasized' : 'border.muted'}
      shadow={done ? 'none' : 'card'}
      transition="background 0.2s, border-color 0.2s"
      data-testid="habit-card"
    >
      <Card.Body py="4" px={{ base: '4', md: '5' }}>
        <HStack justify="space-between" gap="4">
          <HStack gap="4" minW="0">
            <Box
              w="11"
              h="11"
              borderRadius="full"
              display="grid"
              placeItems="center"
              flexShrink={0}
              bg={done ? 'brand.solid' : habit.current_streak > 0 ? 'streak.subtle' : 'bg.muted'}
              color={done ? 'white' : habit.current_streak > 0 ? 'streak.fg' : 'fg.subtle'}
              aria-hidden
            >
              {done ? <Check size={20} strokeWidth={3} /> : <Flame size={20} />}
            </Box>
            <Stack gap="0.5" minW="0">
              <HStack gap="2">
                <Text fontWeight="semibold" fontSize="md" truncate>
                  {habit.name}
                </Text>
                {habit.frequency === 'weekly' && (
                  <Badge variant="subtle" size="sm" borderRadius="full">
                    Weekly
                  </Badge>
                )}
              </HStack>
              <HStack
                gap="1.5"
                fontSize="sm"
                color={habit.current_streak > 0 ? 'streak.fg' : 'fg.muted'}
              >
                <Text
                  data-testid="streak"
                  fontWeight={habit.current_streak > 0 ? 'medium' : 'normal'}
                >
                  {habit.current_streak > 0
                    ? `${plural(habit.current_streak, unit)} streak`
                    : 'No streak yet'}
                </Text>
                {habit.longest_streak > habit.current_streak && (
                  <Text color="fg.muted">· best {habit.longest_streak}</Text>
                )}
              </HStack>
            </Stack>
          </HStack>

          <HStack gap="1" flexShrink={0}>
            {done ? (
              <>
                <Button
                  colorPalette="brand"
                  variant="plain"
                  size="md"
                  pointerEvents="none"
                  tabIndex={-1}
                  color="brand.fg"
                  px="2"
                  display={{ base: 'none', sm: 'inline-flex' }}
                >
                  Done
                </Button>
                <IconButton
                  aria-label={`Undo check-in for ${habit.name}`}
                  variant="ghost"
                  size="md"
                  loading={undo.isPending}
                  onClick={() =>
                    habit.last_checkin_date &&
                    undo.mutate({ id: habit.id, date: habit.last_checkin_date })
                  }
                >
                  <Undo2 size={18} />
                </IconButton>
              </>
            ) : (
              <Button
                colorPalette="brand"
                variant="solid"
                size="md"
                borderRadius="full"
                px="5"
                loading={checkIn.isPending}
                onClick={onCheckIn}
              >
                Check in
              </Button>
            )}
            <Menu.Root onSelect={(d) => d.value === 'archive' && onArchive()}>
              <Menu.Trigger asChild>
                <IconButton aria-label={`Options for ${habit.name}`} variant="ghost" size="md">
                  <MoreHorizontal size={18} />
                </IconButton>
              </Menu.Trigger>
              <Portal>
                <Menu.Positioner>
                  <Menu.Content>
                    <Menu.Item value="archive" color="fg.error">
                      <Archive size={16} /> Archive habit
                    </Menu.Item>
                  </Menu.Content>
                </Menu.Positioner>
              </Portal>
            </Menu.Root>
          </HStack>
        </HStack>
      </Card.Body>
    </Card.Root>
  );
}
