import { Box, Flex, Heading, HStack, Stack, Text } from '@chakra-ui/react';
import { BellRing, Flame, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';

const points = [
  { icon: <Flame size={18} />, text: 'Streaks and milestones that make tomorrow easier' },
  { icon: <BellRing size={18} />, text: 'Email reminders at the time you choose' },
  { icon: <ShieldCheck size={18} />, text: 'No analytics cookies until you say yes' },
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <Flex minH="100dvh" bg="bg">
      <Flex flex="1" direction="column" px={{ base: '5', md: '10' }} py="6">
        <Logo />
        <Flex flex="1" align="center" justify="center" py="10">
          <Box w="full" maxW="sm">
            {children}
          </Box>
        </Flex>
      </Flex>

      <Flex
        display={{ base: 'none', lg: 'flex' }}
        flex="1"
        m="3"
        borderRadius="3xl"
        bgGradient="to-br"
        gradientFrom="brand.700"
        gradientTo="brand.950"
        color="white"
        direction="column"
        justify="center"
        px="16"
        position="relative"
        overflow="hidden"
      >
        <Box
          position="absolute"
          top="-20"
          right="-20"
          w="96"
          h="96"
          borderRadius="full"
          bg="brand.400"
          opacity="0.2"
          filter="blur(60px)"
        />
        <Stack gap="10" maxW="md" position="relative">
          <Heading fontSize="4xl" fontWeight="semibold" letterSpacing="-0.03em" lineHeight="1.1">
            One small check-in a day adds up.
          </Heading>
          <Stack gap="4">
            {points.map((p) => (
              <HStack key={p.text} gap="3" align="center">
                <Box
                  w="9"
                  h="9"
                  borderRadius="l3"
                  bg="whiteAlpha.200"
                  display="grid"
                  placeItems="center"
                  flexShrink={0}
                >
                  {p.icon}
                </Box>
                <Text color="whiteAlpha.900">{p.text}</Text>
              </HStack>
            ))}
          </Stack>
        </Stack>
      </Flex>
    </Flex>
  );
}
