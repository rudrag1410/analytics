import { Center, Stack, Text } from '@chakra-ui/react';
import { LogoMark } from '@/components/Logo';

/**
 * Full-page loading state for client components whose first render happens on the server.
 * Static on purpose: Chakra's Spinner injects keyframes as an inline style during SSR, which
 * the client does not reproduce, so it causes a hydration mismatch here.
 */
export function PageLoader({ minH = '100dvh' }: { minH?: string }) {
  return (
    <Center minH={minH}>
      <Stack align="center" gap="3" role="status">
        <LogoMark size={10} />
        <Text fontSize="sm" color="fg.muted">
          Loading…
        </Text>
      </Stack>
    </Center>
  );
}
