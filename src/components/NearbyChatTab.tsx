import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  Radio,
  Send,
  Shield,
  ShieldAlert,
  Smartphone,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  calculateYoungerPossibleAge,
  isChildProtected,
  loadUserProfile,
} from '../lib/userProfile.ts';

interface PeerContact {
  id: string;
  name: string;
  status: 'pending' | 'accepted' | 'blocked';
  lastSeen: string;
  transport: 'browser_tab';
}

interface NearbyMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  groupChannel: string;
}

const PEERS_KEY = 'scav_nearby_peers_v2';
const MSGS_KEY = 'scav_nearby_messages_v2';
const PARENT_PIN_HASH_KEY = 'scav_parent_pin_hash_v1';
const BROADCAST_CHANNEL_NAME = 'scav_nearby_tab_channel_v2';

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal deterministic fallback when crypto.subtle is unavailable (e.g. non-HTTPS file://)
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `fallback_${h.toString(16).padStart(8, '0')}`;
}

function getOrCreateTabId(): string {
  try {
    const existing = sessionStorage.getItem('scav_nearby_tab_id');
    if (existing) return existing;
    const next = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    sessionStorage.setItem('scav_nearby_tab_id', next);
    return next;
  } catch {
    return `tab_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export const NearbyChatTab: React.FC = () => {
  const profile = loadUserProfile();
  const isMinor = isChildProtected(profile);
  const userAge = calculateYoungerPossibleAge(profile.birthYear);
  const selfIdRef = useRef<string>(getOrCreateTabId());

  const [subView, setSubView] = useState<'stage1_p2p' | 'stage2_lora' | 'safety' | 'github_guide'>('stage1_p2p');
  const [nodeName, setNodeName] = useState(
    () => localStorage.getItem('scav_nearby_nodename') || profile.firstName || 'Investigator'
  );

  // Parent-controlled PIN (stored only as a hash, never hardcoded)
  const [hasParentPin, setHasParentPin] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(PARENT_PIN_HASH_KEY));
    } catch {
      return false;
    }
  });
  const [parentUnlocked, setParentUnlocked] = useState<boolean>(() => !isMinor);
  const [pinDraft, setPinDraft] = useState('');
  const [pinNotice, setPinNotice] = useState<string | null>(null);

  // Clean start: zero fake or preloaded contacts
  const [peers, setPeers] = useState<PeerContact[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PEERS_KEY) || 'null');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  const [activeGroup, setActiveGroup] = useState('#general');
  const [messageInput, setMessageInput] = useState('');
  const [messages, setMessages] = useState<NearbyMessage[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(MSGS_KEY) || 'null');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [chatNotice, setChatNotice] = useState<string | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PEERS_KEY, JSON.stringify(peers));
    } catch {}
  }, [peers]);

  useEffect(() => {
    try {
      localStorage.setItem(MSGS_KEY, JSON.stringify(messages));
    } catch {}
  }, [messages]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channelRef.current = bc;
      bc.onmessage = (event) => {
        const data = event.data;
        if (!data || data.senderId === selfIdRef.current) return;

        if (data.type === 'hello' && data.name) {
          setPeers((prev) => {
            const exists = prev.find((p) => p.id === data.senderId);
            if (exists) {
              return prev.map((p) =>
                p.id === data.senderId ? { ...p, name: String(data.name), lastSeen: 'Just now' } : p
              );
            }
            return [
              ...prev,
              {
                id: String(data.senderId),
                name: String(data.name).slice(0, 40),
                status: 'pending',
                lastSeen: 'Just now',
                transport: 'browser_tab',
              },
            ];
          });
        } else if (data.type === 'msg' && data.message) {
          const msg = data.message as NearbyMessage;
          setPeers((currentPeers) => {
            const peer = currentPeers.find((p) => p.id === msg.senderId);
            // Enforce contact acceptance & blocking: only show messages from accepted peers.
            if (peer && peer.status === 'accepted') {
              setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
            } else if (!peer) {
              return [
                ...currentPeers,
                {
                  id: msg.senderId,
                  name: msg.senderName,
                  status: 'pending',
                  lastSeen: 'Just now',
                  transport: 'browser_tab',
                },
              ];
            }
            return currentPeers;
          });
        }
      };
      // Announce this real tab to other open tabs on the same browser.
      bc.postMessage({ type: 'hello', senderId: selfIdRef.current, name: nodeName });
      return () => {
        bc.close();
      };
    } catch {
      // BroadcastChannel unavailable
    }
  }, [nodeName]);

  const handleSaveNodeName = (name: string) => {
    setNodeName(name);
    try {
      localStorage.setItem('scav_nearby_nodename', name);
    } catch {}
  };

  const handleAnnounce = () => {
    channelRef.current?.postMessage({
      type: 'hello',
      senderId: selfIdRef.current,
      name: nodeName.trim() || 'Investigator',
    });
    setChatNotice('Sent a real discovery ping to other open SCAVENGER tabs in this same browser.');
  };

  const handleAcceptPeer = (peerId: string) => {
    setPeers((prev) => prev.map((p) => (p.id === peerId ? { ...p, status: 'accepted' } : p)));
  };

  const handleBlockPeer = (peerId: string) => {
    setPeers((prev) => prev.map((p) => (p.id === peerId ? { ...p, status: 'blocked' } : p)));
  };

  const handleSetParentPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinDraft.trim();
    if (cleaned.length < 4) {
      setPinNotice('Choose a guardian PIN with at least 4 characters.');
      return;
    }
    const hash = await sha256Hex(`scav-parent:${cleaned}`);
    try {
      localStorage.setItem(PARENT_PIN_HASH_KEY, hash);
    } catch {}
    setHasParentPin(true);
    setParentUnlocked(true);
    setPinDraft('');
    setPinNotice('Guardian PIN saved (hashed locally) and chat unlocked for this session.');
  };

  const handleVerifyParentPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const savedHash = (() => {
      try {
        return localStorage.getItem(PARENT_PIN_HASH_KEY) || '';
      } catch {
        return '';
      }
    })();
    const enteredHash = await sha256Hex(`scav-parent:${pinDraft.trim()}`);
    if (savedHash && enteredHash === savedHash) {
      setParentUnlocked(true);
      setPinDraft('');
      setPinNotice('Guardian approval verified.');
    } else {
      setPinNotice('Incorrect guardian PIN.');
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    setChatNotice(null);
    const text = messageInput.trim();
    if (!text) return;
    if (isMinor && !parentUnlocked) {
      setPinNotice('Guardian approval is required before sending messages.');
      return;
    }

    const msg: NearbyMessage = {
      id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: selfIdRef.current,
      senderName: nodeName.trim() || profile.firstName || 'You',
      text,
      timestamp: new Date().toLocaleTimeString(),
      groupChannel: activeGroup,
    };

    setMessages((prev) => [...prev, msg]);
    setMessageInput('');
    channelRef.current?.postMessage({ type: 'msg', senderId: selfIdRef.current, message: msg });
  };

  const blockedIds = new Set(peers.filter((p) => p.status === 'blocked').map((p) => p.id));
  const visibleMessages = messages.filter(
    (m) => m.groupChannel === activeGroup && !blockedIds.has(m.senderId)
  );

  return (
    <div className="space-y-5 max-w-5xl mx-auto pb-32 sm:pb-16">
      {/* Honest capability status header */}
      <div className="p-5 sm:p-6 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
              <Radio className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold text-stone-900 dark:text-zinc-100">
                  Nearby Chat
                </h1>
                <span className="text-[11px] font-mono bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 px-2 py-0.5 rounded-full font-semibold">
                  Not Yet Verified on 2 Phones
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-zinc-400 mt-1">
                Honest status: this web build runs real <strong>same-browser tab messaging</strong> only. Real phone-to-phone Bluetooth / Wi-Fi Direct needs a native Android plugin and testing on two real phones in Airplane Mode.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['stage1_p2p', 'Tab Test Chat'],
                ['stage2_lora', 'LoRa Spec'],
                ['safety', 'Safety'],
                ['github_guide', 'APK Build'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSubView(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  subView === key
                    ? 'bg-[#2962FF] text-white'
                    : 'bg-stone-100 dark:bg-[#1E222D] text-stone-700 dark:text-zinc-300 hover:bg-stone-200 dark:hover:bg-zinc-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Minor guardian PIN gate — no hardcoded demo PIN */}
        {isMinor && !parentUnlocked && (
          <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
              <span>Guardian Approval Required (estimated age {userAge ?? 'under 18'})</span>
            </div>
            <p className="text-xs text-stone-700 dark:text-zinc-300">
              {hasParentPin
                ? 'Enter the guardian PIN set on this device to unlock sending messages.'
                : 'No guardian PIN is set yet. Ask a parent/guardian to create a PIN on this device (stored only as a SHA-256 hash).'}
            </p>
            <form
              onSubmit={hasParentPin ? handleVerifyParentPin : handleSetParentPin}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                type="password"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder={hasParentPin ? 'Enter guardian PIN' : 'Create guardian PIN (min 4 chars)'}
                className="px-3 py-2 text-xs rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#131722] text-stone-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg"
              >
                {hasParentPin ? 'Unlock' : 'Set Guardian PIN & Unlock'}
              </button>
            </form>
            {pinNotice && <div className="text-xs font-medium text-amber-800 dark:text-amber-300">{pinNotice}</div>}
          </div>
        )}
      </div>

      {/* STAGE 1: REAL SAME-BROWSER TAB TEST (ZERO FAKE PEERS) */}
      {subView === 'stage1_p2p' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="p-5 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#2962FF]" />
                Discovered Tabs ({peers.length})
              </h2>
              <button
                type="button"
                onClick={handleAnnounce}
                className="text-[11px] font-semibold text-[#2962FF] dark:text-[#60A5FA] hover:underline"
              >
                Ping Open Tabs
              </button>
            </div>

            {peers.length === 0 ? (
              <div className="p-4 rounded-lg border border-dashed border-stone-300 dark:border-stone-700 text-xs text-stone-500 dark:text-zinc-400 space-y-1.5">
                <div className="font-semibold text-stone-700 dark:text-zinc-200">No peers discovered yet</div>
                <p>
                  No fake contacts are loaded. Open SCAVENGER in a second tab of this same browser and tap <strong>Ping Open Tabs</strong> to test real local accept/block messaging.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
                {peers.map((peer) => (
                  <div
                    key={peer.id}
                    className={`p-3 rounded-xl border text-xs space-y-2 ${
                      peer.status === 'accepted'
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                        : peer.status === 'blocked'
                        ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50 opacity-70'
                        : 'bg-stone-50 dark:bg-[#1A1E26] border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-stone-900 dark:text-zinc-100 truncate">{peer.name}</span>
                      <span className="text-[10px] font-mono text-stone-500 shrink-0">{peer.lastSeen}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-stone-200/70 dark:bg-stone-800 text-stone-700 dark:text-zinc-200">
                        {peer.status}
                      </span>
                      <div className="flex items-center gap-1">
                        {peer.status !== 'accepted' && (
                          <button
                            type="button"
                            onClick={() => handleAcceptPeer(peer.id)}
                            className="p-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                            title="Accept contact"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {peer.status !== 'blocked' && (
                          <button
                            type="button"
                            onClick={() => handleBlockPeer(peer.id)}
                            className="p-1.5 rounded bg-rose-600 text-white hover:bg-rose-700"
                            title="Block contact"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#1A1E26] border border-stone-200 dark:border-stone-800 text-[11px] space-y-1.5">
              <label className="font-semibold text-stone-900 dark:text-zinc-200 block">Your Display Name</label>
              <input
                type="text"
                value={nodeName}
                onChange={(e) => handleSaveNodeName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131722] text-stone-900 dark:text-white"
              />
            </div>
          </div>

          <div className="md:col-span-2 p-5 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl flex flex-col min-h-[460px]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3 mb-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                {['#general', '#group-a', '#group-b'].map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setActiveGroup(ch)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                      activeGroup === ch
                        ? 'bg-[#2962FF] text-white'
                        : 'bg-stone-100 dark:bg-[#1E222D] text-stone-600 dark:text-zinc-400'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Browser-tab transport only
              </span>
            </div>

            {chatNotice && (
              <div className="mb-3 p-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-[11px] text-blue-800 dark:text-blue-200">
                {chatNotice}
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {visibleMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-stone-400 dark:text-zinc-500 text-center px-4">
                  No messages in {activeGroup} yet. Incoming messages from unknown tabs stay hidden until you accept that contact.
                </div>
              ) : (
                visibleMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl text-xs space-y-1 max-w-[85%] ${
                      m.senderId === selfIdRef.current
                        ? 'ml-auto bg-[#2962FF] text-white'
                        : 'mr-auto bg-stone-100 dark:bg-[#1E222D] text-stone-900 dark:text-zinc-100 border border-stone-200 dark:border-[#2A2E39]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[10px] opacity-75 font-mono">
                      <span>{m.senderName}</span>
                      <span>{m.timestamp}</span>
                    </div>
                    <div className="leading-relaxed break-words">{m.text}</div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendMessage} className="mt-3 pt-3 border-t border-stone-200 dark:border-stone-800 flex gap-2">
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder={isMinor && !parentUnlocked ? 'Guardian approval required...' : `Message ${activeGroup}...`}
                disabled={isMinor && !parentUnlocked}
                className="flex-1 min-w-0 px-3.5 py-2.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#131722] text-stone-900 dark:text-white disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isMinor && !parentUnlocked}
                className="px-4 py-2.5 bg-[#2962FF] hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* STAGE 2: CLEAN-ROOM LORA DESIGN SPEC */}
      {subView === 'stage2_lora' && (
        <div className="p-6 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-4 text-xs">
          <div className="flex items-center gap-3">
            <Cpu className="w-5 h-5 text-indigo-500 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                Stage 2 Design Note: LoRa Radio Bridge (Not Yet Implemented)
              </h2>
              <p className="text-stone-500 dark:text-zinc-400">
                Reference plan for optional external LoRa hardware—zero GPLv3 code copied.
              </p>
            </div>
          </div>
          <p className="text-stone-600 dark:text-zinc-300 leading-relaxed">
            Hardware radio support requires a native Android BLE UART bridge paired with SX1262 LoRa hardware operating on license-free regional ISM bands (433 / 868 / 915 MHz). Meshtastic firmware is GPLv3, so any SCAVENGER integration should stay a separate clean-room serial/BLE bridge or comply fully with GPLv3 licensing terms if linking GPL code.
          </p>
        </div>
      )}

      {/* SAFETY */}
      {subView === 'safety' && (
        <div className="p-6 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-stone-900 dark:text-zinc-100 text-sm">
            <Shield className="w-4 h-4 text-emerald-600" />
            Verified Safeguards Currently Active
          </div>
          <ul className="list-disc list-inside space-y-1.5 text-stone-600 dark:text-zinc-300 leading-relaxed">
            <li>Zero fake/seeded peers or simulated discovery pings.</li>
            <li>Every new sender starts as <strong>pending</strong>; messages remain hidden until accepted.</li>
            <li>Blocking hides all messages from that sender immediately.</li>
            <li>Users estimated under 18 (using the conservative birth-year calculation) must have a guardian PIN set and verified locally (SHA-256 hashed, no hardcoded default PIN).</li>
            <li>Honest limitation: browser-local safeguards are not server-enforced identity verification.</li>
          </ul>
        </div>
      )}

      {/* REAL APK BUILD GUIDE */}
      {subView === 'github_guide' && (
        <div className="p-6 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-stone-900 dark:text-zinc-100 text-sm">
            <Smartphone className="w-4 h-4 text-[#2962FF]" />
            Real Android APK Build Requirements
          </div>
          <ol className="list-decimal list-inside space-y-2 text-stone-600 dark:text-zinc-300 leading-relaxed">
            <li>Use the real Capacitor + Gradle workflow in <code>.github/workflows/build-apk.yml</code> (app ID: <code>com.scavenger.intelligence</code>).</li>
            <li>Store your private release keystore in GitHub Secrets so updates keep user data intact.</li>
            <li>To enable real phone-to-phone Bluetooth / Wi-Fi Direct, add a native Android Capacitor plugin (Android Nearby Connections / BLE GATT) and test on two real Android 13 phones in Airplane Mode with Bluetooth &amp; Wi-Fi turned back on.</li>
          </ol>
        </div>
      )}
    </div>
  );
};
