export type HandshakeStatus = 'none' | 'pending' | 'confirmed';

export class HandshakeResponseDto {
  status!: HandshakeStatus;
  hasUserApproved!: boolean;
}

// listings is empty when the chat has no listing
export class ChatHandshakeDto {
  listings!: {
    id: number;
    clientId: number;
    title: { ar: string; fr: string; en: string };
  }[];
}
