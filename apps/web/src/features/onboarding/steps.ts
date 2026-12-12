import type { Goal } from '@habitloop/contracts';

/** Step names match `onboarding_step_*.step_name` in the tracking plan. */
export const STEPS = [
  { step: 1, name: 'pick_goal', title: 'What are you working on?' },
  { step: 2, name: 'create_habit', title: 'Create your first habit' },
  { step: 3, name: 'set_reminder', title: 'When should we remind you?' },
] as const;

export const GOALS: { value: Goal; label: string; description: string }[] = [
  { value: 'health', label: 'Health', description: 'Move more, sleep better, eat well' },
  { value: 'productivity', label: 'Productivity', description: 'Focus, plan, finish things' },
  { value: 'learning', label: 'Learning', description: 'Read, practise, build a skill' },
  { value: 'mindfulness', label: 'Mindfulness', description: 'Calm, gratitude, less screen' },
  { value: 'other', label: 'Something else', description: 'You know what you need' },
];

export const SUGGESTIONS: Record<Goal, string[]> = {
  health: ['Walk 20 minutes', 'Drink 2L of water', 'Stretch for 5 minutes'],
  productivity: ['Plan tomorrow tonight', 'One hour of deep work', 'Inbox zero'],
  learning: ['Read 10 pages', 'Practise a language for 15 min', 'Write 200 words'],
  mindfulness: ['Meditate 5 minutes', 'Write 3 gratitudes', 'No phone after 10pm'],
  other: ['Call a friend', 'Tidy for 10 minutes', 'Cook at home'],
};
