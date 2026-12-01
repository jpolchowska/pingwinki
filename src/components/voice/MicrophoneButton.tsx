import { Icon } from '@/components/ui/Icon';
import type { VoiceStatus } from '@/hooks/useVoiceConversation';
import styles from './MicrophoneButton.module.css';

interface MicrophoneButtonProps {
  status: VoiceStatus;
  callActive: boolean;
  disabled: boolean;
  onClick: () => void;
}

export function MicrophoneButton({
  status,
  callActive,
  disabled,
  onClick,
}: MicrophoneButtonProps) {
  const label = getLabel(status, callActive);

  return (
    <div className={styles.bar}>
      <button
        type="button"
        className={`${styles.button} ${status === 'listening' ? styles.live : ''}`}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        <Icon name={status === 'idle' ? 'microphone' : 'stop'} size={32} />
      </button>
      <span aria-hidden="true">{label}</span>
    </div>
  );
}

function getLabel(status: VoiceStatus, callActive: boolean): string {
  if (callActive) return 'Zakończ';
  if (status === 'listening') return 'Gotowe';
  if (status === 'speaking') return 'Przerwij';
  return 'Mów';
}
