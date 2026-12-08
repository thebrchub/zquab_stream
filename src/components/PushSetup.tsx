import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRooms } from '../context/RoomsContext';
import { closeReadChatNotifications, isPushSupported, onForegroundPush, registerPush } from '../services/pushService';

const TOAST_MS = 8000;

// Keeps this browser's push token registered for the signed-in account (only
// once the person has allowed notifications), shows messages that arrive
// while the site is open as a toast, and closes the notifications of chats
// that were read (for example on another device).
export function PushSetup() {
  const { user } = useAuth();
  const { rooms } = useRooms();
  const navigate = useNavigate();
  const userId = user && !user.is_guest ? user.user_id : '';

  useEffect(() => {
    if (userId) void registerPush(userId);
  }, [userId]);

  useEffect(() => {
    if (!userId || !isPushSupported()) return;
    const readIds = new Set(rooms.filter((r) => (r.unread_count || 0) === 0).map((r) => r.room_id));
    const closeRead = () => {
      if (document.visibilityState === 'visible') void closeReadChatNotifications(readIds);
    };
    closeRead();
    document.addEventListener('visibilitychange', closeRead);
    return () => document.removeEventListener('visibilitychange', closeRead);
  }, [userId, rooms]);

  useEffect(() => {
    if (!userId) return;
    return onForegroundPush((message) => {
      const target = new URL(message.link || '/', window.location.origin);
      const path = target.origin === window.location.origin ? target.pathname + target.search : '/';
      toast.custom((t) => (
        <div className="flex items-center gap-3 w-[340px] max-w-[92vw] rounded-2xl bg-zinc-900 border border-white/10 p-3 shadow-2xl">
          {message.icon && <img src={message.icon} alt="" className="w-11 h-11 rounded-full object-cover border border-white/10 shrink-0" />}
          <button
            className="min-w-0 flex-1 text-left"
            onClick={() => {
              toast.dismiss(t.id);
              navigate(path);
            }}
          >
            <p className="text-sm font-bold text-white truncate">{message.title}</p>
            {message.body && <p className="text-xs text-zinc-400 truncate">{message.body}</p>}
          </button>
          <button onClick={() => toast.dismiss(t.id)} className="shrink-0 p-1 text-zinc-500 hover:text-white transition-colors" title="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
      ), { id: message.tag || undefined, duration: TOAST_MS });
    });
  }, [userId, navigate]);

  return null;
}
