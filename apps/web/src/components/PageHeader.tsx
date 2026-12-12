import { Heading, HStack, Stack, Text } from '@chakra-ui/react';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: ReactNode;
  /** Small line above the title (a date, a section name). */
  eyebrow?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}

/** The title block every signed-in page starts with. */
export function PageHeader({ title, eyebrow, description, actions }: PageHeaderProps) {
  return (
    <HStack justify="space-between" align="end" flexWrap="wrap" gap="4">
      <Stack gap="1" minW="0">
        {eyebrow && (
          <Text color="fg.muted" fontSize="sm" fontWeight="medium">
            {eyebrow}
          </Text>
        )}
        <Heading as="h1" size={{ base: '2xl', md: '3xl' }} letterSpacing="-0.025em">
          {title}
        </Heading>
        {description && <Text color="fg.muted">{description}</Text>}
      </Stack>
      {actions && (
        <HStack gap="3" flexWrap="wrap">
          {actions}
        </HStack>
      )}
    </HStack>
  );
}
