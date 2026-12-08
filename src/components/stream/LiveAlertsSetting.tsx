import { Bell, MessageCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotificationPrefs } from '../../context/NotificationPrefsContext';
import { registerPush } from '../../services/pushService';

interface SwitchRowProps {
  icon: React.ReactNode;
  title: string;
  text: string;
  on: boolean;
  onToggle: () => void;
}

function SwitchRow({ icon, title, text, on, onToggle }: SwitchRowProps) {
  return (
    <section className="flex items-center justify-between gap-4 rounded-[1.5rem] border border-white/[0.09] bg-[#101115] p-5">
      <div className="flex items-start gap-3 min-w-0">
        {icon}
        <div className="min-w-0">
          <p className="text-sm font-bold text-white">{title}</p>
          <p className="text-xs text-zinc-400 leading-5">{text}</p>
        </div>
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-label={title}
        onClick={onToggle}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-blue-500' : 'bg-zinc-700'}`}
      >
        <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
      </button>
    </section>
  );
}

// On/off switches for push notifications (saved to the account, so they apply on every device).
export function LiveAlertsSetting() {
  const { creatorLiveAlerts, setCreatorLiveAlerts, messageAlerts, setMessageAlerts } = useNotificationPrefs();
  const { user } = useAuth();

  // Turning one on is the moment to ask this browser for permission.
  const askPermission = () => {
    if (user && !user.is_guest) void registerPush(user.user_id, { ask: true });
  };

  return (
    <div className="space-y-4">
      <SwitchRow
        icon={<Bell className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />}
        title="Live alerts"
        text="Get a notification when a creator you follow goes live."
        on={creatorLiveAlerts}
        onToggle={() => {
          if (!creatorLiveAlerts) askPermission();
          void setCreatorLiveAlerts(!creatorLiveAlerts);
        }}
      />
      <SwitchRow
        icon={<MessageCircle className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />}
        title="Message alerts"
        text="Get a notification for messages you haven't read."
        on={messageAlerts}
        onToggle={() => {
          if (!messageAlerts) askPermission();
          void setMessageAlerts(!messageAlerts);
        }}
      />
    </div>
  );
}
