import { Box, Container, Flex, HStack, Link, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import NextLink from 'next/link';
import type { ReactNode } from 'react';
import { CookieSettingsButton } from '@/components/ConsentBanner';
import { CtaLink, CtaTextLink } from '@/components/CtaLink';
import { Logo } from '@/components/Logo';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <Flex direction="column" minH="100dvh" bg="bg">
      <Box
        as="header"
        position="sticky"
        top="0"
        zIndex="docked"
        borderBottomWidth="1px"
        borderColor="border.muted"
        bg="bg/80"
        backdropFilter="saturate(180%) blur(12px)"
      >
        <Container maxW="6xl">
          <Flex h="16" align="center" justify="space-between">
            <Logo />
            <HStack gap={{ base: '2', md: '3' }}>
              <Link
                asChild
                color="fg.muted"
                fontWeight="medium"
                fontSize="sm"
                px="3"
                py="2"
                borderRadius="l2"
                _hover={{ color: 'fg', bg: 'bg.muted', textDecoration: 'none' }}
                display={{ base: 'none', sm: 'inline-flex' }}
              >
                <NextLink href="/pricing">Pricing</NextLink>
              </Link>
              <Link
                asChild
                color="fg.muted"
                fontWeight="medium"
                fontSize="sm"
                px="3"
                py="2"
                borderRadius="l2"
                _hover={{ color: 'fg', bg: 'bg.muted', textDecoration: 'none' }}
              >
                <NextLink href="/login">Log in</NextLink>
              </Link>
              <CtaLink
                href="/signup"
                ctaId="navbar_start_free"
                location="navbar"
                colorPalette="brand"
                size="sm"
              >
                Start free
              </CtaLink>
            </HStack>
          </Flex>
        </Container>
      </Box>

      <Box as="main" flex="1">
        {children}
      </Box>

      <Box as="footer" borderTopWidth="1px" borderColor="border.muted" bg="bg.canvas">
        <Container maxW="6xl" py={{ base: '10', md: '14' }}>
          <SimpleGrid columns={{ base: 1, md: 3 }} gap="10">
            <Stack gap="3">
              <Logo />
              <Text color="fg.muted" fontSize="sm" maxW="xs">
                Small habits, real streaks. One tap a day, with reminders that bring you back.
              </Text>
            </Stack>
            <Stack gap="3" fontSize="sm">
              <Text fontWeight="semibold">Product</Text>
              <Link asChild color="fg.muted">
                <NextLink href="/pricing">Pricing</NextLink>
              </Link>
              <Link asChild color="fg.muted">
                <NextLink href="/login">Log in</NextLink>
              </Link>
              <CtaTextLink href="/signup" ctaId="footer_signup" location="footer" color="fg.muted">
                Sign up
              </CtaTextLink>
            </Stack>
            <Stack gap="3" fontSize="sm" alignItems="start">
              <Text fontWeight="semibold">Privacy</Text>
              <Text color="fg.muted">
                Analytics cookies only after you say yes. Your habit names never leave HabitLoop.
              </Text>
              <CookieSettingsButton />
            </Stack>
          </SimpleGrid>
          <Text color="fg.subtle" fontSize="xs" mt="10">
            © {new Date().getFullYear()} HabitLoop
          </Text>
        </Container>
      </Box>
    </Flex>
  );
}
