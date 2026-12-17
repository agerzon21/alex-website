/** Conversations that aren't emails: the channel of a thread, and what people call it. Each has its own file in server/. */
export const CHATS = { whatsapp: 'WhatsApp', instagram: 'Instagram' } as const;
export type Chat = keyof typeof CHATS;
export const chatName = (channel: string | null | undefined): string | undefined => CHATS[channel as Chat];
