import { Box, Container, Flex } from '@chakra-ui/react';
import type { Metadata } from 'next';
import { Logo } from '@/components/Logo';
import { OnboardingWizard } from '@/features/onboarding/OnboardingWizard';

export const metadata: Metadata = { title: 'Get started' };

export default function OnboardingPage() {
  return (
    <Box minH="100dvh" bg="bg.canvas">
      <Flex h="16" px={{ base: '5', md: '8' }} align="center">
        <Logo href="/onboarding" />
      </Flex>
      <Container maxW="xl" py={{ base: '4', md: '10' }}>
        <Box
          bg="bg"
          borderWidth="1px"
          borderColor="border.muted"
          borderRadius="2xl"
          shadow="lifted"
          p={{ base: '6', md: '10' }}
        >
          <OnboardingWizard />
        </Box>
      </Container>
    </Box>
  );
}
