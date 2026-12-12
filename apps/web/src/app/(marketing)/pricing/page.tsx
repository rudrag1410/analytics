import { Box, Container, Heading, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import type { Metadata } from 'next';
import { PricingPlans } from './PricingPlans';

export const metadata: Metadata = { title: 'Pricing' };

const faqs = [
  {
    q: 'Do I need a card?',
    a: 'No. Free and Pro both start without any payment details.',
  },
  {
    q: 'What happens when I hit 3 habits on Free?',
    a: 'Your habits and streaks stay as they are. You can archive one, or switch to Pro to add more.',
  },
  {
    q: 'Can I go back to Free?',
    a: 'Yes, any time from Settings. Your habits and check-ins are kept.',
  },
  {
    q: 'What do you track about me?',
    a: 'Google Analytics only runs after you accept analytics cookies. Your habit names are never sent to it.',
  },
];

export default function PricingPage() {
  return (
    <Box bgGradient="to-b" gradientFrom="brand.subtle" gradientTo="bg" gradientVia="bg">
      <Container maxW="6xl" py={{ base: '14', md: '20' }}>
        <Stack gap="4" textAlign="center" mb={{ base: '10', md: '14' }} align="center">
          <Text color="brand.fg" fontWeight="semibold" fontSize="sm">
            Pricing
          </Text>
          <Heading
            as="h1"
            fontSize={{ base: '4xl', md: '5xl' }}
            fontWeight="semibold"
            letterSpacing="-0.04em"
          >
            Simple pricing
          </Heading>
          <Text color="fg.muted" fontSize="lg" maxW="md">
            Start free. Upgrade when three habits are not enough.
          </Text>
        </Stack>
        <PricingPlans />

        <Stack gap="8" mt={{ base: '16', md: '24' }} maxW="4xl" mx="auto">
          <Heading as="h2" fontSize={{ base: '2xl', md: '3xl' }} letterSpacing="-0.03em">
            Questions
          </Heading>
          <SimpleGrid columns={{ base: 1, md: 2 }} gapX="10" gapY="8">
            {faqs.map((f) => (
              <Stack key={f.q} gap="2">
                <Text fontWeight="semibold">{f.q}</Text>
                <Text color="fg.muted">{f.a}</Text>
              </Stack>
            ))}
          </SimpleGrid>
        </Stack>
      </Container>
    </Box>
  );
}
