import { Box, HStack, Text } from '@chakra-ui/react';
import { RefreshCcw } from 'lucide-react';
import NextLink from 'next/link';

export function LogoMark({ size = 8 }: { size?: number }) {
  return (
    <Box
      w={size}
      h={size}
      borderRadius="l2"
      bgGradient="to-br"
      gradientFrom="brand.500"
      gradientTo="brand.700"
      color="white"
      display="grid"
      placeItems="center"
      shadow="card"
      flexShrink={0}
    >
      <RefreshCcw size={size * 2.2} strokeWidth={2.75} aria-hidden />
    </Box>
  );
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <NextLink href={href} aria-label="HabitLoop home">
      <HStack gap="2.5">
        <LogoMark />
        <Text fontWeight="semibold" fontSize="lg" letterSpacing="-0.02em" color="fg">
          HabitLoop
        </Text>
      </HStack>
    </NextLink>
  );
}
