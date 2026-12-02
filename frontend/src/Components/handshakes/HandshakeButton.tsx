import { Check, Handshake as HandshakeIcon } from 'lucide-react';
import { useHandshake } from '../../hooks/useHandshake';
import type { Handshake } from '../../services/handshakeService';
import type { HandshakeTranslations } from '../../translations';
import { Button } from '@/Components/ui/button';

interface HandshakeButtonProps
{
  listingId: number;
  clientId: number;
  t: HandshakeTranslations;
}

// text for each state
function getButtonText(handshake: Handshake | null, loading: boolean, t: HandshakeTranslations): string
{
  if (loading)
    return t.loading;
  if (!handshake)
    return t.unavailable;
  if (handshake.status === 'confirmed')
    return t.confirmed;
  if (handshake.hasUserApproved)
    return t.waiting;
  if (handshake.status === 'pending')
    return t.approve;
  return t.propose;
}

// colors for each state
function getButtonLook(handshake: Handshake | null, disabled: boolean): string
{
  if (handshake?.status === 'confirmed')
    return 'bg-irent-success-soft text-irent-success';
  if (disabled)
    return 'bg-irent-background text-irent-muted';
  if (handshake?.status === 'pending')
    return 'bg-irent-primary shadow-sm hover:bg-irent-primary-dark';
  return 'shadow-sm';
}

// the handshake button
export default function HandshakeButton({ listingId, clientId, t }: HandshakeButtonProps)
{
  const { handshake, loading, error, approve } = useHandshake(listingId, clientId);
  const disabled = loading || !handshake || handshake.hasUserApproved;
  const confirmed = handshake?.status === 'confirmed';
  const look = getButtonLook(handshake, disabled);

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        onClick={approve}
        disabled={disabled}
        className={`font-bold whitespace-nowrap disabled:opacity-100 ${look}`}
      >
        {confirmed ? <Check size={18} aria-hidden="true" /> : <HandshakeIcon size={18} aria-hidden="true" />}
        {getButtonText(handshake, loading, t)}
      </Button>
      {error && (
        <p role="alert" className="text-xs text-irent-danger">
          {t.error}
        </p>
      )}
    </div>
  );
}
